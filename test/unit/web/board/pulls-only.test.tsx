// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardApi } from "../../../../src/web/board/api";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { showList } from "./support";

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

const task = (id: string, kind: BoardTask["kind"]): BoardTask => ({
  id,
  kind,
  service: "github",
  title: id,
  status: "open",
  closed: false,
  parentId: null,
  start: null,
  due: "2026-12-20",
  closedAt: null,
  updatedAt: "2026-12-10T00:00:00Z",
  review: null,
  sourceKey: "github:github.com/o/r",
  sourceLabel: "o/r",
  assigneeNames: [],
  tags: [],
  milestones: [],
  assigneeTip: null,
});

const state: BoardState = {
  projectName: "案件A",
  scope: { kind: "project" },
  tasks: [task("issue", "issue"), task("pr", "pull_request"), task("mr", "merge_request")],
  sources: [
    {
      sourceKey: "github:github.com/o/r",
      sourceLabel: "o/r",
      service: "github",
      fetchedAt: "2026-12-10T00:00:00Z",
      error: null,
    },
  ],
  links: [],
  refresh: { running: false, done: 0, total: 0, generation: 0, finishedAt: null, failed: [] },
};

async function mount() {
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
  window.history.replaceState(null, "", "/?project=%E6%A1%88%E4%BB%B6A&pulls=only");
  await act(() => {
    render(
      <BoardPage query={{ project: "案件A", pulls: "only" }} today="2026-12-26" api={api} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  await showList(host);
  return host;
}

describe("PR/MRだけの一覧", () => {
  it("PR/MRだけを一覧で出し、ガントへ切り替えると範囲を戻す", async () => {
    const root = await mount();
    expect(root.textContent).toContain("pr");
    expect(root.textContent).toContain("mr");
    expect(root.textContent).not.toContain("issue");
    const note = root.querySelector(".pull-only-note");
    expect(note?.textContent).toContain("PR/MR だけを見せています");
    expect(note?.querySelector("a")?.getAttribute("href")).toBe("/?project=%E6%A1%88%E4%BB%B6A");
    await act(() => {
      [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")]
        .find((button) => button.textContent === "ガント")
        ?.click();
    });
    expect(window.location.search).not.toContain("pulls=only");
    expect(root.textContent).toContain("issue");
    expect(root.querySelector(".pull-only-note")).toBeNull();
  });
});
