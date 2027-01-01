// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import type { BoardApi } from "../../../../src/web/board/api";
import type { BoardState } from "../../../../src/core/messages";
import { BoardPage } from "../../../../src/web/board/BoardPage";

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

it("保存条件を初期の札へ反映する", async () => {
  const state: BoardState = {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [],
    sources: [],
    links: [],
    refresh: { running: false, done: 0, total: 0, generation: 0, finishedAt: null, failed: [] },
  };
  const api: BoardApi = {
    nav: () =>
      Promise.resolve({
        projects: [],
        missingConnections: [],
        cacheRebuilt: false,
        refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
      }),
    state: () => Promise.resolve({ kind: "ok", state }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <BoardPage
        api={api}
        query={{ project: "案件A", savedSearch: "3" }}
        savedSearch={{
          id: 3,
          name: "条件",
          match: "by-kind" as const,
          keywords: [{ kind: "tag", value: "重要" }],
        }}
        today="2026-12-26"
      />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  expect(host.textContent).toContain("タグ: 重要");
});
