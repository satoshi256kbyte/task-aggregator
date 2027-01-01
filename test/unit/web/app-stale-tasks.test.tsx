// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NavResponse } from "../../../src/core/messages";
import { App } from "../../../src/web/App";
import { httpBoardApi } from "../../../src/web/board/api";
import type { BoardApi } from "../../../src/web/board/api";
import { STALE_INPUT_DEBOUNCE_MS } from "../../../src/web/StaleTasksDialog";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動く
afterEach(async () => {
  vi.unstubAllGlobals();
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

const nav: NavResponse = {
  projects: [{ name: "案件A", services: [] }],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};
const state = {
  projectName: "案件A",
  scope: { kind: "project" as const },
  tasks: [],
  sources: [],
  links: [],
  refresh: { running: false, done: 0, total: 0, generation: 0, finishedAt: null, failed: [] },
};
const counts = { days: 365, sources: [], total: 2, cacheTotal: 5 };

describe("古い課題の削除(App)", () => {
  it("削除したあと、課題の画面と案件の一覧を読み直す", async () => {
    const load = vi.fn(() => Promise.resolve({ kind: "ok" as const, state }));
    const navLoad = vi.fn(() => Promise.resolve(nav));
    const api: BoardApi = {
      nav: navLoad,
      state: load,
      refresh: () => Promise.resolve({ kind: "failed" }),
      refetch: () => Promise.resolve({ kind: "failed" }),
      status: () => Promise.resolve(null),
      staleTasks: () => Promise.resolve({ kind: "ok", counts }),
      deleteStaleTasks: () =>
        Promise.resolve({ kind: "deleted", result: { deleted: 2, remaining: 3 } }),
    };
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <App path="/" search="?project=%E6%A1%88%E4%BB%B6A" boardApi={api} />,
        host as HTMLElement,
      );
    });
    await act(() => Promise.resolve());
    const boardLoads = load.mock.calls.length;
    const navLoads = navLoad.mock.calls.length;
    await act(() => {
      host?.querySelector<HTMLButtonElement>("nav .stale-tasks")?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, STALE_INPUT_DEBOUNCE_MS + 50));
    });
    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])]
        .find((b) => b.textContent === "削除する")
        ?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(() => Promise.resolve());
    expect(load.mock.calls.length).toBeGreaterThan(boardLoads);
    expect(navLoad.mock.calls.length).toBeGreaterThan(navLoads);
    expect(host.querySelector("nav p[role='status']")?.textContent).toContain("2件削除しました");
  });

  it("削除の口がない API では、ボタンを出さない", async () => {
    const api: BoardApi = {
      nav: () => Promise.resolve(nav),
      state: () => Promise.resolve({ kind: "not-found" }),
      refresh: () => Promise.resolve({ kind: "failed" }),
      refetch: () => Promise.resolve({ kind: "failed" }),
      status: () => Promise.resolve(null),
    };
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(<App path="/" boardApi={api} />, host as HTMLElement);
    });
    await act(() => Promise.resolve());
    expect(host.querySelector(".stale-tasks")).toBeNull();
  });
});

describe("httpBoardApi の古い課題の削除", () => {
  const reply = (status: number, body: unknown = {}) =>
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

  it("件数: 200 は ok、422 は invalid、ほかと通信の失敗は failed", async () => {
    const fetchMock = reply(200, counts);
    vi.stubGlobal("fetch", fetchMock);
    expect(await httpBoardApi.staleTasks?.(365)).toEqual({ kind: "ok", counts });
    expect(fetchMock).toHaveBeenCalledWith("/api/stale-tasks?days=365");
    vi.stubGlobal("fetch", reply(422));
    expect(await httpBoardApi.staleTasks?.(0)).toEqual({ kind: "invalid" });
    vi.stubGlobal("fetch", reply(500));
    expect(await httpBoardApi.staleTasks?.(1)).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", () => Promise.reject(new Error("x")));
    expect(await httpBoardApi.staleTasks?.(1)).toEqual({ kind: "failed" });
  });

  it("削除: JSON で days と expected を送り、200 は deleted、409 は changed か busy", async () => {
    const fetchMock = reply(200, { deleted: 2, remaining: 3 });
    vi.stubGlobal("fetch", fetchMock);
    expect(await httpBoardApi.deleteStaleTasks?.(365, 2)).toEqual({
      kind: "deleted",
      result: { deleted: 2, remaining: 3 },
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/stale-tasks/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ days: 365, expected: 2 }),
    });
    vi.stubGlobal("fetch", reply(409, { error: "changed", current: counts }));
    expect(await httpBoardApi.deleteStaleTasks?.(365, 1)).toEqual({
      kind: "changed",
      current: counts,
    });
    vi.stubGlobal("fetch", reply(409, { error: "busy" }));
    expect(await httpBoardApi.deleteStaleTasks?.(365, 1)).toEqual({ kind: "busy" });
    vi.stubGlobal("fetch", reply(422));
    expect(await httpBoardApi.deleteStaleTasks?.(365, 1)).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", () => Promise.reject(new Error("x")));
    expect(await httpBoardApi.deleteStaleTasks?.(365, 1)).toEqual({ kind: "failed" });
  });
});
