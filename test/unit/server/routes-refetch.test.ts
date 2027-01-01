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
const ISSUES = "https://api.github.com/repos/org/front/issues";
const ISSUES_B = "https://api.github.com/repos/org/back/issues";

let t: TestApp;
let board: BoardContext;

const issue = (repo: string, n: number) => ({
  number: n,
  title: `${repo} ${String(n)}`,
  state: "open",
  assignees: [],
  html_url: `https://github.com/org/${repo}/issues/${String(n)}`,
  updated_at: "2026-12-10T05:00:00Z",
});

beforeEach(() => {
  board = {
    memory: emptySyncMemory(),
    job: new RefreshJob({ now: () => new Date("2026-12-26T00:00:00Z"), initialGeneration: 0 }),
    gate: new RateLimitGate(),
    cacheRebuilt: false,
  };
  t = makeApp({ env: { GITHUB_TOKEN: "ghp_refetch" }, board });
  saveSettings(
    t.db,
    {
      projects: [
        { name: "案件A", sources: ["https://github.com/org/front"] },
        { name: "案件B", sources: ["https://github.com/org/front", "https://github.com/org/back"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
  server.use(
    http.get("https://api.github.com/repos/org/:repo/issues/comments", () => HttpResponse.json([])),
    http.post("https://api.github.com/graphql", () =>
      HttpResponse.json({
        data: {
          repository: {
            pullRequests: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
          },
        },
      }),
    ),
  );
});
afterEach(() => {
  t.close();
});

const post = () => t.app.request(`${BASE}/api/refetch`, json({}, { method: "POST" }));
const state = async (project: string) =>
  (await (
    await t.app.request(`${BASE}/api/state?project=${encodeURIComponent(project)}`)
  ).json()) as BoardState;

describe("POST /api/refetch(contracts/http.md)", () => {
  it("202 を返し、裏で全部の案件の取得元を、同じ取得元は1回だけ取り直す", async () => {
    let frontCalls = 0;
    server.use(
      http.get(ISSUES, () => {
        frontCalls += 1;
        return HttpResponse.json([issue("front", 1)]);
      }),
      http.get(ISSUES_B, () => HttpResponse.json([issue("back", 1)])),
    );
    const res = await post();
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ running: true, total: 2 });
    await board.job.whenIdle();
    expect(frontCalls).toBe(1);
    expect((await state("案件B")).tasks.map((task) => task.title).sort()).toEqual([
      "back 1",
      "front 1",
    ]);
  });

  it("最後まで届いた取得元では、消えた課題が外れる", async () => {
    let gone = false;
    server.use(
      http.get(ISSUES, () =>
        HttpResponse.json(gone ? [issue("front", 2)] : [issue("front", 1), issue("front", 2)]),
      ),
      http.get(ISSUES_B, () => HttpResponse.json([])),
    );
    await post();
    await board.job.whenIdle();
    gone = true;
    await post();
    await board.job.whenIdle();
    expect((await state("案件A")).tasks.map((task) => task.title)).toEqual(["front 2"]);
  });

  it("上限で止まったときは、続きを SQLite に残し、次の回で続きから取る", async () => {
    const pages: string[] = [];
    server.use(
      http.get(ISSUES, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
        pages.push(String(page));
        return HttpResponse.json([issue("front", page)], {
          headers: { link: `<${ISSUES}?page=${String(page + 1)}>; rel="next"` },
        });
      }),
      http.get(ISSUES_B, () => HttpResponse.json([])),
    );
    await post();
    await board.job.whenIdle();
    const progress = readCache(t.db).sources["github:github.com/org/front"]?.refetch;
    // 続きの位置は、最後に取ったページ。次の回は、そのページから読み直す
    expect(progress?.next).toBe("20");
    await post();
    await board.job.whenIdle();
    expect(pages[20]).toBe("20");
  });

  it("失敗した取得元の課題は残り、失敗が様子に出る", async () => {
    let fail = false;
    server.use(
      http.get(ISSUES, () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json([issue("front", 1)]),
      ),
      http.get(ISSUES_B, () => HttpResponse.json([])),
    );
    await post();
    await board.job.whenIdle();
    fail = true;
    await post();
    await board.job.whenIdle();
    const status = (await (await t.app.request(`${BASE}/api/refresh`)).json()) as RefreshStatus;
    expect(status.failed).toEqual([{ sourceKey: "github:github.com/org/front", kind: "http" }]);
    expect((await state("案件A")).tasks.map((task) => task.title)).toEqual(["front 1"]);
  });

  it("更新中は 409(本文は空)。更新と全部取り直しは、同じ更新中を共有する", async () => {
    let release: () => void = () => undefined;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(ISSUES, async () => {
        await wait;
        return HttpResponse.json([]);
      }),
      http.get(ISSUES_B, () => HttpResponse.json([])),
    );
    expect((await post()).status).toBe(202);
    const again = await post();
    expect(again.status).toBe(409);
    expect(await again.text()).toBe("");
    const refresh = await t.app.request(
      `${BASE}/api/refresh`,
      json({ project: "案件A" }, { method: "POST" }),
    );
    expect(refresh.status).toBe(409);
    release();
    await board.job.whenIdle();
  });
});
