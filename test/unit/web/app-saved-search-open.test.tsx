// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import type { NavResponse } from "../../../src/core/messages";
import type { BoardApi } from "../../../src/web/board/api";
import { App } from "../../../src/web/App";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動いて document を探す
afterEach(async () => {
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

it("App は URL の保存条件を BoardPage へ渡す", async () => {
  const nav: NavResponse = {
    projects: [
      {
        name: "案件A",
        services: [],
        savedSearches: [
          {
            id: 3,
            name: "条件",
            match: "by-kind" as const,
            keywords: [{ kind: "tag", value: "重要" }],
          },
        ],
      },
    ],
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
  const api: BoardApi = {
    nav: () => Promise.resolve(nav),
    state: () => Promise.resolve({ kind: "ok", state }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <App path="/" search="?project=%E6%A1%88%E4%BB%B6A&savedSearch=3" boardApi={api} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  expect(host.textContent).toContain("タグ: 重要");
});
