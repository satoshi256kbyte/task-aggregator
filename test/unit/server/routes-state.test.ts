import http from "node:http";
import https from "node:https";
import net from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardState, NavResponse } from "../../../src/core/messages";
import { saveCacheSources } from "../../../src/db/cache-write";
import { saveSettings } from "../../../src/db/settings-write";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp;
beforeEach(() => {
  t = makeApp();
  saveSettings(
    t.db,
    {
      projects: [{ name: "案件A", sources: ["https://github.com/org/front"] }],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
  const key = "github:github.com/org/front";
  saveCacheSources(
    t.db,
    {
      version: 5,
      sources: {
        [key]: {
          fetchedAt: "2026-12-10T00:00:00Z",
          complete: true,
          commentsSince: null,
          refetch: null,
          tasks: [
            {
              id: "github:github.com/org/front#1",
              kind: "issue",
              service: "github",
              title: "題名",
              status: "open",
              closed: false,
              parentId: null,
              assignees: [],
              tags: [],
              milestones: [],
              start: null,
              due: null,
              closedAt: null,
              url: "https://github.com/org/front/issues/1",
              updatedAt: "2026-12-10T00:00:00Z",
              refs: [],
              commentRefs: [],
              review: null,
            },
          ],
        },
      },
    },
    [key],
    new Set([key]),
  );
});
afterEach(() => {
  t.close();
  vi.restoreAllMocks();
});

const get = (query = "", init: RequestInit = {}) =>
  t.app.request(`${BASE}/api/state${query}`, init);

describe("GET /api/state(contracts/http.md)", () => {
  it("範囲のクエリがなければ、ナビゲーションの案件の一覧だけを返す", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = (await res.json()) as NavResponse;
    expect(body.projects.map((p) => p.name)).toEqual(["案件A"]);
    expect(body).not.toHaveProperty("tasks");
    expect(body.refetch).toEqual({
      api: { backlog: 0, github: 1, gitlab: 0 },
      csv: 0,
    });
  });

  it("範囲のクエリがあれば、その案件の状態と更新の様子を返す", async () => {
    const res = await get("?project=%E6%A1%88%E4%BB%B6A&service=github");
    expect(res.status).toBe(200);
    const body = (await res.json()) as BoardState;
    expect(body.scope).toEqual({ kind: "service", service: "github" });
    expect(body.tasks.map((task) => task.openUrl)).toEqual([
      "https://github.com/org/front/issues/1",
    ]);
    expect(body.refresh).toMatchObject({ running: false, done: 0, total: 0 });
  });

  it("取得元のキーで範囲を指せる", async () => {
    const res = await get(
      `?project=${encodeURIComponent("案件A")}&source=${encodeURIComponent("github:github.com/org/front")}`,
    );
    expect(res.status).toBe(200);
  });

  it("知らない案件と取得元、service と source の両方は 404", async () => {
    expect((await get("?project=nope")).status).toBe(404);
    expect((await get(`?project=${encodeURIComponent("案件A")}&source=x`)).status).toBe(404);
    expect(
      (await get(`?project=${encodeURIComponent("案件A")}&service=github&source=x`)).status,
    ).toBe(404);
    expect((await get("?service=github")).status).toBe(404);
  });

  it("Host と Origin の検査を通る", async () => {
    const res = await t.app.request("http://evil.example/api/state", {
      headers: { host: "evil.example" },
    });
    expect(res.status).toBe(403);
  });

  it("外へ通信しない", async () => {
    const spies = [
      vi.spyOn(globalThis, "fetch"),
      vi.spyOn(http, "request"),
      vi.spyOn(https, "request"),
      vi.spyOn(net.Socket.prototype, "connect"),
    ];
    await get();
    await get(`?project=${encodeURIComponent("案件A")}`);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
