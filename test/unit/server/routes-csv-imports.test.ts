import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CsvImportState } from "../../../src/core/messages";
import { readCache } from "../../../src/db/cache-read";
import { saveCacheSources } from "../../../src/db/cache-write";
import { saveSettings } from "../../../src/db/settings-write";
import { emptySyncMemory } from "../../../src/server/board";
import { RefreshJob } from "../../../src/server/refresh-job";
import type { BoardContext } from "../../../src/server/routes/board";
import { RateLimitGate } from "../../../src/server/sync/refresh";
import { csvBytes, csvOfKey } from "../../helpers/backlog-csv";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

const ABC = "backlog:a.backlog.com/projects/ABC";
// 設定の URL のキーは小文字。大文字と小文字を区別せずに振り分ける
const XYZ = "backlog:a.backlog.com/projects/xyz";
const SHARED_A = "backlog:one.backlog.com/projects/SHR";
const SHARED_B = "backlog:two.backlog.com/projects/SHR";

let t: TestApp;
let board: BoardContext;

interface Part {
  name: string;
  bytes: Buffer;
  modified?: string;
}

function form(parts: readonly Part[]): FormData {
  const data = new FormData();
  for (const part of parts) {
    data.append("files", new File([part.bytes as BlobPart], part.name, { type: "text/csv" }));
  }
  for (const part of parts) data.append("modified", part.modified ?? "1767225600000");
  return data;
}

const upload = (parts: readonly Part[], headers: Record<string, string> = {}) =>
  t.app.request(`${BASE}/api/csv-imports`, { method: "POST", body: form(parts), headers });

const status = async () =>
  (await (await t.app.request(`${BASE}/api/csv-imports`)).json()) as CsvImportState;

/** 裏の取り込みが終わるまで待つ */
async function finished(): Promise<CsvImportState> {
  await board.job.whenIdle();
  return status();
}

const decide = (decisions: unknown) =>
  t.app.request(`${BASE}/api/csv-imports/decisions`, json({ decisions }, { method: "POST" }));

function titlesOf(key: string): string[] {
  return (readCache(t.db).sources[key]?.tasks ?? []).map((task) => task.title).sort();
}

beforeEach(() => {
  board = {
    memory: emptySyncMemory(),
    job: new RefreshJob({ now: () => new Date("2027-01-01T00:00:00Z"), initialGeneration: 0 }),
    gate: new RateLimitGate(),
    cacheRebuilt: false,
  };
  t = makeApp({ board });
  saveSettings(
    t.db,
    {
      projects: [
        {
          name: "案件ABC",
          sources: ["https://a.backlog.com/projects/ABC", "https://github.com/org/repo"],
        },
        { name: "案件XYZ", sources: ["https://a.backlog.com/projects/xyz"] },
        { name: "共有1", sources: ["https://one.backlog.com/projects/SHR"] },
        { name: "共有2", sources: ["https://two.backlog.com/projects/SHR"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
});

afterEach(() => {
  t.close();
});

describe("POST /api/csv-imports", () => {
  it("プロジェクトキーで取得元へ振り分け、課題を置き換える(route-by-project-key)", async () => {
    const res = await upload([
      { name: "abc.csv", bytes: csvOfKey("ABC", [1, 2], "ABC") },
      { name: "xyz.CSV", bytes: csvOfKey("XYZ", [7], "XYZ") },
    ]);
    expect(res.status).toBe(202);
    const started = (await res.json()) as CsvImportState;
    expect(started.total).toBe(2);
    const done = await finished();
    expect(done.running).toBe(false);
    expect(done.done).toBe(2);
    expect(done.waiting).toBe(0);
    expect(done.files.map((f) => f.state)).toEqual(["imported", "imported"]);
    expect(done.files[0]?.target).toEqual({ projectNames: ["案件ABC"], sourceLabel: "ABC" });
    expect(titlesOf(ABC)).toEqual(["ABC 1", "ABC 2"]);
    expect(titlesOf(XYZ)).toEqual(["XYZ 7"]);
    expect(done.generation).toBe(1);
    expect(done.finishedAt).not.toBeNull();
    expect(readCache(t.db).sources[ABC]?.fetchedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("別のプロジェクトキーの行は飛ばし、飛ばした数を伝える", async () => {
    await upload([
      {
        name: "mixed.csv",
        bytes: csvBytes([{ key: "ABC-1" }, { key: "ABC-2" }, { key: "XYZ-1" }, { key: "odd" }]),
      },
    ]);
    const done = await finished();
    expect(done.files[0]).toMatchObject({ state: "imported", skippedRows: 2 });
    expect(titlesOf(ABC)).toHaveLength(2);
  });

  it("CSV にない課題は外れる", async () => {
    await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1, 2, 3], "古") }]);
    await finished();
    await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [3], "新") }]);
    await finished();
    expect(titlesOf(ABC)).toEqual(["新 3"]);
  });

  it("1つ失敗しても、ほかは進む。失敗した取り込み先は前のまま(keep-going-when-one-csv-fails)", async () => {
    await upload([{ name: "first.csv", bytes: csvOfKey("ABC", [1], "前") }]);
    await finished();
    await upload([
      { name: "shape.csv", bytes: Buffer.from("a,b\n1,2\n") },
      { name: "nokey.csv", bytes: csvBytes([{ key: "ぜんぶ形が違う" }]) },
      { name: "empty.csv", bytes: csvBytes([]) },
      {
        name: "many.csv",
        bytes: csvBytes(
          Array.from({ length: 10_001 }, (_, i) => ({ key: `ABC-${String(i + 1)}` })),
        ),
      },
      { name: "good.csv", bytes: csvOfKey("XYZ", [1], "良") },
    ]);
    const done = await finished();
    expect(done.files.map((f) => [f.state, f.reason])).toEqual([
      ["failed", "bad-format"],
      ["failed", "no-key"],
      ["failed", "no-key"],
      ["failed", "too-many-rows"],
      ["imported", undefined],
    ]);
    expect(titlesOf(ABC)).toEqual(["前 1"]);
    expect(titlesOf(XYZ)).toEqual(["良 1"]);
    expect(done.done).toBe(5);
  });

  it("同じ取得元へ行く CSV は、更新時刻の新しい1つだけを使う(keep-newest-csv-for-a-source)", async () => {
    await upload([
      { name: "old.csv", bytes: csvOfKey("ABC", [1], "古い"), modified: "1767225600000" },
      { name: "new.csv", bytes: csvOfKey("ABC", [2], "新しい"), modified: "1767312000000" },
    ]);
    const done = await finished();
    expect(done.files.map((f) => f.state)).toEqual(["superseded", "imported"]);
    expect(titlesOf(ABC)).toEqual(["新しい 2"]);
  });

  it("更新時刻が同じなら、名前の順で先のものを使う", async () => {
    await upload([
      { name: "b.csv", bytes: csvOfKey("ABC", [1], "B") },
      { name: "a.csv", bytes: csvOfKey("ABC", [2], "A") },
    ]);
    const done = await finished();
    expect(done.files.map((f) => f.state)).toEqual(["superseded", "imported"]);
  });

  it("控えの最後に取った時刻より古い CSV は取り込まず、それでも取り込むで取り込める(skip-older-csv)", async () => {
    await upload([
      { name: "new.csv", bytes: csvOfKey("ABC", [1], "新"), modified: "1767312000000" },
    ]);
    await finished();
    await upload([
      { name: "old.csv", bytes: csvOfKey("ABC", [2], "古"), modified: "1767225600000" },
    ]);
    const done = await finished();
    expect(done.files[0]).toMatchObject({ state: "older", forceable: true });
    expect(titlesOf(ABC)).toEqual(["新 1"]);
    const forced = await decide([{ index: 0, action: "force" }]);
    expect(forced.status).toBe(200);
    const after = (await forced.json()) as CsvImportState;
    expect(after.files[0]).toMatchObject({ state: "imported" });
    expect(titlesOf(ABC)).toEqual(["古 2"]);
    expect(readCache(t.db).sources[ABC]?.fetchedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(after.generation).toBeGreaterThan(done.generation);
  });

  it("キーが重なるときは選択待ちにし、選んだ取得元へ取り込む。同じキーの CSV には使い回す(choose-when-key-is-shared)", async () => {
    await upload([
      { name: "s1.csv", bytes: csvOfKey("SHR", [1], "一つ目") },
      { name: "s2.csv", bytes: csvOfKey("SHR", [2], "二つ目"), modified: "1767312000000" },
      { name: "abc.csv", bytes: csvOfKey("ABC", [1], "別") },
    ]);
    const waiting = await finished();
    expect(waiting.running).toBe(false);
    expect(waiting.waiting).toBe(2);
    expect(waiting.done).toBe(1);
    const first = waiting.files[0];
    expect(first?.state).toBe("waiting");
    expect(first?.candidates?.map((c) => [c.host, c.key, c.projectNames])).toEqual([
      ["one.backlog.com", "SHR", ["共有1"]],
      ["two.backlog.com", "SHR", ["共有2"]],
    ]);
    expect(JSON.stringify(waiting)).not.toContain("https://");
    expect(titlesOf(ABC)).toEqual(["別 1"]);
    expect(titlesOf(SHARED_A)).toEqual([]);

    // 選ぶまで、新しい取り込みは始められない
    expect((await upload([{ name: "x.csv", bytes: csvOfKey("ABC", [1]) }])).status).toBe(409);

    const target = first?.candidates?.[1]?.id;
    const res = await decide([{ index: 0, action: "target", target }]);
    expect(res.status).toBe(200);
    const after = (await res.json()) as CsvImportState;
    // 同じキーの2つ目は、聞き直さずに同じ取得元へ向く。新しい方だけが使われる
    expect(after.waiting).toBe(0);
    expect(after.files.map((f) => f.state)).toEqual(["superseded", "imported", "imported"]);
    expect(titlesOf(SHARED_B)).toEqual(["二つ目 2"]);
    expect(titlesOf(SHARED_A)).toEqual([]);
  });

  it("候補がないキーは選択待ち。取り込まないを選ぶと捨てる(ignore-unknown-key)", async () => {
    await upload([
      { name: "unknown.csv", bytes: csvOfKey("QQQ", [1]) },
      { name: "abc.csv", bytes: csvOfKey("ABC", [1], "進む") },
    ]);
    const waiting = await finished();
    expect(waiting.files[0]).toMatchObject({ state: "waiting", candidates: [], projectKey: "QQQ" });
    expect(titlesOf(ABC)).toEqual(["進む 1"]);
    const res = await decide([{ index: 0, action: "ignore" }]);
    const after = (await res.json()) as CsvImportState;
    expect(after.files[0]?.state).toBe("ignored");
    expect(after.waiting).toBe(0);
    expect((await upload([{ name: "n.csv", bytes: csvOfKey("ABC", [2]) }])).status).toBe(202);
  });

  it("設定に取得元を足したあと、候補に出て取り込める(add-project-for-unknown-key)", async () => {
    await upload([{ name: "q.csv", bytes: csvOfKey("QQQ", [1], "新案件") }]);
    await finished();
    const settings = (await (await t.app.request(`${BASE}/api/settings`)).json()) as {
      revision: number;
      projects: unknown[];
    };
    const put = await t.app.request(
      `${BASE}/api/settings`,
      json({
        ...settings,
        projects: [
          ...settings.projects,
          { name: "追加", sources: ["https://a.backlog.com/projects/QQQ"] },
        ],
      }),
    );
    expect(put.status).toBe(200);
    const state = await status();
    const id = state.files[0]?.candidates?.[0]?.id;
    expect(id).toBeDefined();
    const res = await decide([{ index: 0, action: "target", target: id }]);
    expect(res.status).toBe(200);
    expect(titlesOf("backlog:a.backlog.com/projects/QQQ")).toEqual(["新案件 1"]);
  });

  it("更新中は始められず、取り込みの間は更新などを始められない(refuse-import-while-refreshing)", async () => {
    board.job.start({ total: 1, run: () => new Promise(() => undefined) });
    expect((await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1]) }])).status).toBe(409);
    expect(titlesOf(ABC)).toEqual([]);
  });

  it("取り込みの間は、ほかの処理を始められない", async () => {
    const res = await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1]) }]);
    expect(res.status).toBe(202);
    expect(
      board.job.start({ total: 0, run: () => Promise.resolve({ changed: false, failed: [] }) }),
    ).toBe(false);
    const nav = (await (await t.app.request(`${BASE}/api/state`)).json()) as {
      csvImport: { running: boolean; total: number };
    };
    expect(nav.csvImport).toMatchObject({ running: true, total: 1 });
    await finished();
  });

  it("選択待ちは、更新中に選んでも何も書かず 409", async () => {
    await upload([{ name: "q.csv", bytes: csvOfKey("SHR", [1]) }]);
    const waiting = await finished();
    const target = waiting.files[0]?.candidates?.[0]?.id;
    board.job.start({ total: 1, run: () => new Promise(() => undefined) });
    const res = await decide([{ index: 0, action: "target", target }]);
    expect(res.status).toBe(409);
    expect((await status()).files[0]?.state).toBe("waiting");
    expect(titlesOf(SHARED_A)).toEqual([]);
  });

  it("選択待ちのときは、更新などを妨げない", async () => {
    await upload([{ name: "q.csv", bytes: csvOfKey("SHR", [1]) }]);
    await finished();
    expect(
      board.job.start({ total: 0, run: () => Promise.resolve({ changed: false, failed: [] }) }),
    ).toBe(true);
  });

  it("DELETE は、結果を閉じ、選択待ちを捨てる", async () => {
    await upload([{ name: "q.csv", bytes: csvOfKey("SHR", [1]) }]);
    await finished();
    const res = await t.app.request(`${BASE}/api/csv-imports`, json({}, { method: "DELETE" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ total: 0, waiting: 0, files: [] });
  });

  it("DELETE は、進んでいる間は何も止めない", async () => {
    await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1]) }]);
    const res = await t.app.request(`${BASE}/api/csv-imports`, json({}, { method: "DELETE" }));
    expect(((await res.json()) as CsvImportState).total).toBe(1);
    await finished();
  });
});

describe("POST /api/csv-imports の検査", () => {
  it.each([
    ["CSV でない名前", { name: "a.txt", bytes: Buffer.from("x") }, "not-csv"],
    [
      "10 MB を超えるもの",
      { name: "big.csv", bytes: Buffer.alloc(10 * 1024 * 1024 + 1) },
      "too-large",
    ],
    [
      "更新時刻が整数でないもの",
      { name: "a.csv", bytes: Buffer.from("x"), modified: "abc" },
      "bad-modified",
    ],
  ])("%s は 422 で、始めない(reject-unfit-files)", async (_label, part, code) => {
    const res = await upload([part]);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ index: 0, code }] });
    expect((await status()).total).toBe(0);
  });

  it("51個目は too-many", async () => {
    const parts = Array.from({ length: 51 }, (_, i) => ({
      name: `f${String(i)}.csv`,
      bytes: Buffer.from("x"),
    }));
    const res = await upload(parts);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ index: 50, code: "too-many" }] });
  });

  it("名前の区切りより前は捨てる", async () => {
    await upload([{ name: "..\\..\\etc/abc.csv", bytes: csvOfKey("ABC", [1]) }]);
    const done = await finished();
    expect(done.files[0]?.name).toBe("abc.csv");
  });

  it("JSON や空の本文は 415 と 422", async () => {
    const res = await t.app.request(`${BASE}/api/csv-imports`, json({}, { method: "POST" }));
    expect(res.status).toBe(415);
    const empty = await t.app.request(`${BASE}/api/csv-imports`, {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
    });
    expect(empty.status).toBe(422);
    const none = await upload([]);
    expect(none.status).toBe(422);
  });

  it("壊れた multipart は 422", async () => {
    const res = await t.app.request(`${BASE}/api/csv-imports`, {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: "garbage",
    });
    expect(res.status).toBe(422);
  });

  it("本文が 101 MiB を超えるものは、読む前に 413", async () => {
    const res = await t.app.request(`${BASE}/api/csv-imports`, {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=x",
        "content-length": String(101 * 1024 * 1024 + 1),
      },
      body: "x",
    });
    expect(res.status).toBe(413);
  });

  it("Content-Length がなくても、読みながら数えて 413", async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent > 102) {
          controller.close();
          return;
        }
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const res = await t.app.request(
      new Request(`${BASE}/api/csv-imports`, {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=x" },
        body,
        duplex: "half",
      } as RequestInit),
    );
    expect(res.status).toBe(413);
  });

  it("許可リストにない Origin は 403", async () => {
    const res = await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1]) }], {
      origin: "https://evil.example",
    });
    expect(res.status).toBe(403);
    expect((await status()).total).toBe(0);
  });

  it("ほかの変更系は、JSON だけのまま", async () => {
    const res = await t.app.request(`${BASE}/api/refetch`, {
      method: "POST",
      body: form([{ name: "a.csv", bytes: Buffer.from("x") }]),
    });
    expect(res.status).toBe(415);
  });
});

describe("POST /api/csv-imports/decisions の検査", () => {
  beforeEach(async () => {
    await upload([
      { name: "q.csv", bytes: csvOfKey("SHR", [1]) },
      { name: "abc.csv", bytes: csvOfKey("ABC", [1]) },
    ]);
    await finished();
  });

  it.each([
    ["知らない index", [{ index: 9, action: "ignore" }]],
    ["状態に合わない選択", [{ index: 1, action: "ignore" }]],
    ["古くないものの force", [{ index: 1, action: "force" }]],
    ["知らない候補", [{ index: 0, action: "target", target: "unknown" }]],
    [
      "同じ index の重なり",
      [
        { index: 0, action: "ignore" },
        { index: 0, action: "ignore" },
      ],
    ],
  ])("%s は 422 で、何も変えない", async (_label, decisions) => {
    const res = await decide(decisions);
    expect(res.status).toBe(422);
    expect((await status()).waiting).toBe(1);
  });

  it.each([
    ["decisions がない", {}],
    ["配列でない", { decisions: "x" }],
    ["index が整数でない", { decisions: [{ index: "0", action: "ignore" }] }],
    ["action が違う", { decisions: [{ index: 0, action: "drop" }] }],
    ["target に候補がない", { decisions: [{ index: 0, action: "target" }] }],
    ["要素がオブジェクトでない", { decisions: [1] }],
  ])("形が違う本文(%s)は 422", async (_label, body) => {
    const res = await t.app.request(
      `${BASE}/api/csv-imports/decisions`,
      json(body, { method: "POST" }),
    );
    expect(res.status).toBe(422);
  });

  it("JSON でない本文は 422", async () => {
    const res = await t.app.request(`${BASE}/api/csv-imports/decisions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    expect(res.status).toBe(422);
  });
});

describe("ログとメモリ", () => {
  it("ログには件数だけを出し、名前と中身を出さない", async () => {
    await upload([{ name: "秘密の名前.csv", bytes: csvOfKey("ABC", [1], "秘密の題名") }]);
    await finished();
    const log = t.lines.join("\n");
    expect(log).toContain("CSV を取り込みました");
    expect(log).not.toContain("秘密");
  });

  it("保存の失敗は write-failed にして、取り込み先を前のままにする", async () => {
    await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [1], "前") }]);
    await finished();
    t.db.exec(
      "CREATE TRIGGER fail_write BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT, 'x'); END",
    );
    await upload([{ name: "a.csv", bytes: csvOfKey("ABC", [2], "後"), modified: "1767312000000" }]);
    const done = await finished();
    expect(done.files[0]).toMatchObject({ state: "failed", reason: "write-failed" });
    expect(titlesOf(ABC)).toEqual(["前 1"]);
    saveCacheSources(t.db, { version: 5, sources: {} }, [], new Set());
  });
});
