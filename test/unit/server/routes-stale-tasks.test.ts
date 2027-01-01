import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StaleTasksResponse } from "../../../src/core/messages";
import type { SourceCache, Task } from "../../../src/core/types";
import { readCache } from "../../../src/db/cache-read";
import { saveCacheSources } from "../../../src/db/cache-write";
import { saveSettings } from "../../../src/db/settings-write";
import { emptySyncMemory } from "../../../src/server/board";
import { RefreshJob } from "../../../src/server/refresh-job";
import type { BoardContext } from "../../../src/server/routes/board";
import { RateLimitGate } from "../../../src/server/sync/refresh";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

const A = "github:github.com/org/front";
const KA = "K@github:github.com/org/front";
const CSV = "backlog:b.example/PROJ";
let t: TestApp;
let board: BoardContext;

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  kind: "issue",
  service: "github",
  title: `題名 ${id}`,
  status: "closed",
  closed: true,
  parentId: null,
  assignees: [],
  tags: [],
  milestones: [],
  start: null,
  due: null,
  closedAt: "2020-01-01",
  url: `https://github.com/org/front/issues/${id}`,
  updatedAt: "2020-01-02T00:00:00Z",
  refs: [],
  commentRefs: [],
  review: null,
  ...over,
});

function save(key: string, tasks: Task[]): void {
  const entry: SourceCache = {
    fetchedAt: "2026-12-10T00:00:00Z",
    complete: true,
    tasks,
    commentsSince: null,
    refetch: null,
  };
  saveCacheSources(t.db, { version: 5, sources: { [key]: entry } }, [key], new Set([A, KA, CSV]));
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
        { name: "案件A", sources: ["https://github.com/org/front"] },
        { name: "案件K", key: "K", sources: ["https://github.com/org/front"] },
        { name: "案件C", sources: ["https://b.example/PROJ"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
  save(A, [task("1"), task("2"), task("3", { closed: false })]);
  save(KA, [task("1")]);
});
afterEach(() => {
  t.close();
});

const get = (days: string) => t.app.request(`${BASE}/api/stale-tasks?days=${days}`);
const post = (body: unknown, type = "application/json") =>
  t.app.request(`${BASE}/api/stale-tasks/delete`, {
    method: "POST",
    headers: { "content-type": type },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("GET /api/stale-tasks", () => {
  it("取得元ごとの件数と合計と控え全体の件数を返す。案件のキーで分かれた取得元は案件の名前を添える", async () => {
    const res = await get("365");
    expect(res.status).toBe(200);
    const body = (await res.json()) as StaleTasksResponse;
    expect(body.days).toBe(365);
    expect(body.sources).toEqual([
      { sourceKey: A, label: "org/front", count: 2 },
      { sourceKey: KA, projectName: "案件K", label: "org/front", count: 1 },
    ]);
    expect(body.total).toBe(3);
    expect(body.cacheTotal).toBe(4);
  });

  it("日数が範囲外、整数でない、ないときは 422 で、何も変えない", async () => {
    for (const days of ["0", "3651", "1.5", "abc", "", "-1", "１０"]) {
      expect((await get(days)).status, days).toBe(422);
    }
    expect((await t.app.request(`${BASE}/api/stale-tasks`)).status).toBe(422);
    expect(readCache(t.db).sources[A]?.tasks).toHaveLength(3);
  });
});

describe("POST /api/stale-tasks/delete", () => {
  it("確かめた件数なら消し、消した件数と残りを返し、generation を 1 増やし、件数だけをログに出す", async () => {
    const res = await post({ days: 365, expected: 3 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 3, remaining: 1 });
    expect(readCache(t.db).sources[A]?.tasks.map((x) => x.id)).toEqual(["3"]);
    expect(board.job.status().generation).toBe(1);
    expect(t.lines.join("\n")).toContain("3件");
    expect(t.lines.join("\n")).not.toContain("題名");
  });

  it("件数が違えば 409 で、何も消さず、数え直した件数を返す", async () => {
    const res = await post({ days: 365, expected: 2 });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; current: StaleTasksResponse };
    expect(body.error).toBe("changed");
    expect(body.current.total).toBe(3);
    expect(readCache(t.db).sources[A]?.tasks).toHaveLength(3);
    expect(board.job.status().generation).toBe(0);
  });

  it("更新中は 409(busy)で、何も消さない", async () => {
    board.job.start({ total: 1, run: () => new Promise(() => undefined) });
    const res = await post({ days: 365, expected: 3 });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "busy" });
    expect(readCache(t.db).sources[A]?.tasks).toHaveLength(3);
  });

  it("形の違う値は 422、Content-Type が違えば 415", async () => {
    for (const body of [
      "{",
      "[]",
      { days: 0, expected: 1 },
      { days: 1.5, expected: 1 },
      { days: "365", expected: 1 },
      { days: 365 },
      { days: 365, expected: -1 },
      { days: 365, expected: 1.5 },
      { days: 365, expected: "3" },
    ]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await post({ days: 365, expected: 3 }, "text/plain")).status).toBe(415);
    expect(readCache(t.db).sources[A]?.tasks).toHaveLength(3);
  });

  it("対象が0件で0件と確かめたときは、generation を増やさない", async () => {
    const res = await post({ days: 3650, expected: 0 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 0, remaining: 4 });
    expect(board.job.status().generation).toBe(0);
  });
});
