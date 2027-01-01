import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BoardState, RefreshStatus } from "../../../src/core/messages";
import { readCache } from "../../../src/db/cache-read";
import { saveSettings } from "../../../src/db/settings-write";
import { emptySyncMemory } from "../../../src/server/board";
import { RefreshJob } from "../../../src/server/refresh-job";
import type { BoardContext } from "../../../src/server/routes/board";
import { RateLimitGate } from "../../../src/server/sync/refresh";
import { useMsw } from "../../helpers/msw";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

const server = useMsw();
const TOKEN = "ghp_route_refresh_secret";
const ISSUES = "https://api.github.com/repos/org/front/issues";
const ISSUES_API = "https://api.github.com/repos/org/api/issues";
const COMMENTS = "https://api.github.com/repos/org/front/issues/comments";
const GRAPHQL = "https://api.github.com/graphql";

let t: TestApp;
let board: BoardContext;

function issue(n: number, title = `課題 ${String(n)}`) {
  return {
    number: n,
    title,
    state: "open",
    assignees: [{ login: "taro" }],
    html_url: `https://github.com/org/front/issues/${String(n)}`,
    updated_at: "2026-12-10T05:00:00Z",
  };
}

function quietExtras() {
  server.use(
    http.get(COMMENTS, () => HttpResponse.json([])),
    http.get("https://api.github.com/repos/org/api/issues/comments", () => HttpResponse.json([])),
    http.post(GRAPHQL, () =>
      HttpResponse.json({
        data: {
          repository: {
            pullRequests: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
          },
        },
      }),
    ),
  );
}

beforeEach(() => {
  board = {
    memory: emptySyncMemory(),
    job: new RefreshJob({ now: () => new Date("2026-12-26T00:00:00Z"), initialGeneration: 0 }),
    gate: new RateLimitGate(),
    cacheRebuilt: false,
  };
  t = makeApp({ env: { GITHUB_TOKEN: TOKEN }, board });
  saveSettings(
    t.db,
    {
      projects: [
        { name: "案件A", sources: ["https://github.com/org/front", "https://github.com/org/api"] },
        { name: "トークンなし", sources: ["https://gitlab.com/g/p"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
  quietExtras();
});
afterEach(() => {
  t.close();
});

const post = (body: unknown) =>
  t.app.request(`${BASE}/api/refresh`, json(body, { method: "POST" }));
const status = async () =>
  (await (await t.app.request(`${BASE}/api/refresh`)).json()) as RefreshStatus;
const state = async (query: string) =>
  (await (await t.app.request(`${BASE}/api/state?${query}`)).json()) as BoardState;

describe("POST /api/refresh(contracts/http.md、設計 PR #90)", () => {
  it("202 と更新の様子を返し、裏で範囲の取得元だけを更新する", async () => {
    const seen: string[] = [];
    server.use(
      http.get(ISSUES, ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json([issue(1)]);
      }),
      http.get(ISSUES_API, ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json([]);
      }),
    );
    const res = await post({ project: "案件A", source: "github:github.com/org/front" });
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ running: true, done: 0, total: 1 });
    await board.job.whenIdle();
    expect(await status()).toMatchObject({ running: false, done: 1, total: 1, generation: 1 });
    expect(seen.every((url) => url.startsWith(ISSUES))).toBe(true);
    const shown = await state(`project=${encodeURIComponent("案件A")}`);
    expect(shown.tasks.map((task) => task.title)).toEqual(["課題 1"]);
  });

  it("課題が変わらなければ generation は増えない", async () => {
    server.use(
      http.get(ISSUES, () => HttpResponse.json([issue(1)])),
      http.get(ISSUES_API, () => HttpResponse.json([])),
    );
    await post({ project: "案件A" });
    await board.job.whenIdle();
    const first = (await status()).generation;
    await post({ project: "案件A" });
    await board.job.whenIdle();
    expect((await status()).generation).toBe(first);
  });

  it("更新中は 409(本文は空)", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(ISSUES, async () => {
        await gate;
        return HttpResponse.json([]);
      }),
      http.get(ISSUES_API, () => HttpResponse.json([])),
    );
    expect((await post({ project: "案件A" })).status).toBe(202);
    const again = await post({ project: "案件A" });
    expect(again.status).toBe(409);
    expect(await again.text()).toBe("");
    const refetch = await t.app.request(`${BASE}/api/refresh`);
    expect(((await refetch.json()) as RefreshStatus).running).toBe(true);
    release();
    await board.job.whenIdle();
  });

  it("失敗した取得元は前の課題のまま残り、失敗が様子と状態に出る", async () => {
    server.use(
      http.get(ISSUES, () => HttpResponse.json([issue(1)])),
      http.get(ISSUES_API, () => HttpResponse.json([])),
    );
    await post({ project: "案件A" });
    await board.job.whenIdle();
    server.use(http.get(ISSUES, () => new HttpResponse(null, { status: 401 })));
    await post({ project: "案件A" });
    await board.job.whenIdle();
    expect((await status()).failed).toEqual([
      { sourceKey: "github:github.com/org/front", kind: "auth" },
    ]);
    const shown = await state(`project=${encodeURIComponent("案件A")}`);
    expect(shown.tasks.map((task) => task.title)).toEqual(["課題 1"]);
    expect(shown.sources.find((s) => s.sourceKey === "github:github.com/org/front")?.error).toEqual(
      {
        kind: "auth",
        status: 401,
      },
    );
  });

  it("トークンの環境変数がない取得元は取りに行かず、足りない名前だけを伝える", async () => {
    let called = false;
    server.use(
      http.get("https://gitlab.com/*", () => {
        called = true;
        return HttpResponse.json([]);
      }),
    );
    await post({ project: "トークンなし" });
    await board.job.whenIdle();
    expect(called).toBe(false);
    const shown = await state(`project=${encodeURIComponent("トークンなし")}`);
    expect(shown.sources[0]?.error).toMatchObject({
      kind: "missingToken",
      envNames: ["GITLAB_TOKEN"],
    });
  });

  it("トークンの値は、応答にもログにも DB にも出ない", async () => {
    server.use(
      http.get(ISSUES, () => new HttpResponse(`bad ${TOKEN}`, { status: 500 })),
      http.get(ISSUES_API, () => HttpResponse.json([])),
    );
    const res = await post({ project: "案件A" });
    await board.job.whenIdle();
    const texts = [
      await res.text(),
      JSON.stringify(await status()),
      JSON.stringify(await state(`project=${encodeURIComponent("案件A")}`)),
      t.lines.join("\n"),
      JSON.stringify(readCache(t.db)),
    ];
    for (const text of texts) expect(text).not.toContain(TOKEN);
  });

  it("知らない案件と範囲は 404、形の違う本文は 422", async () => {
    expect((await post({ project: "ない" })).status).toBe(404);
    expect((await post({ project: "案件A", source: "x" })).status).toBe(404);
    expect((await post({ project: "案件A", service: "github", source: "x" })).status).toBe(422);
    expect((await post([])).status).toBe(422);
    expect((await post({ project: 1 })).status).toBe(422);
    const broken = await t.app.request(`${BASE}/api/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    expect(broken.status).toBe(422);
  });
});

describe("GET /api/refresh", () => {
  it("一度も更新していなければ、更新中でない様子を返す", async () => {
    expect(await status()).toEqual({
      running: false,
      done: 0,
      total: 0,
      generation: 0,
      finishedAt: null,
      failed: [],
    });
  });
});
