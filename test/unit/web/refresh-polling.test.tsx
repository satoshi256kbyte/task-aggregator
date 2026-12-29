// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardState, NavResponse, RefreshStatus } from "../../../src/core/messages";
import { App } from "../../../src/web/App";
import type { BoardApi } from "../../../src/web/board/api";

let host: HTMLElement | undefined;
beforeEach(() => {
  vi.useFakeTimers();
});
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動いて document を探す
afterEach(async () => {
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
  vi.useRealTimers();
});

const idle: RefreshStatus = {
  running: false,
  done: 0,
  total: 0,
  generation: 1,
  finishedAt: null,
  failed: [],
};
const running: RefreshStatus = { ...idle, running: true, done: 1, total: 2 };

const nav: NavResponse = {
  projects: [{ name: "案件A", services: [] }],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};
const state: BoardState = {
  projectName: "案件A",
  scope: { kind: "project" },
  tasks: [],
  sources: [],
  links: [],
  refresh: idle,
};

/** 問い合わせごとに、応答を返す時を手で決められるようにする */
function slowStatusApi() {
  const calls: ((status: RefreshStatus) => void)[] = [];
  const api: BoardApi = {
    nav: () => Promise.resolve(nav),
    state: () => Promise.resolve({ kind: "ok", state }),
    refresh: () => Promise.resolve({ kind: "started", status: { ...running, done: 0 } }),
    refetch: () => Promise.resolve({ kind: "started", status: { ...running, done: 0 } }),
    status: () =>
      new Promise((resolve) => {
        calls.push(resolve);
      }),
  };
  return { api, calls };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("更新の様子の問い合わせ(refresh-project-tasks/refresh-in-background)", () => {
  it("あとから出した問い合わせの応答が先に着いたら、遅れて着いた古い応答で状態を巻き戻さない", async () => {
    const { api, calls } = slowStatusApi();
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <App path="/" search="?project=案件A" boardApi={api} today="2026-12-26" />,
        host as HTMLElement,
      );
    });
    await flush();
    await act(() => {
      [...(host as HTMLElement).querySelectorAll("button")]
        .find((b) => b.textContent === "更新")
        ?.click();
    });
    await flush();
    // 応答が返らないまま、問い合わせの間隔が2回来る
    await act(() => {
      vi.advanceTimersByTime(2000);
    });
    await act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(calls.length).toBeGreaterThanOrEqual(2);
    // 最後の問い合わせが終わったと答え、そのあとで、前の問い合わせが更新中と答える
    calls[calls.length - 1]?.({ ...idle, done: 2, total: 2 });
    await flush();
    for (const answer of calls.slice(0, -1)) answer(running);
    await flush();
    expect(host.querySelector(".refreshing")).toBeNull();
  });
});
