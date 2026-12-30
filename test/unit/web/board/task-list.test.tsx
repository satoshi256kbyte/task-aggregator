// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardTask } from "../../../../src/core/messages";
import { TaskList } from "../../../../src/web/board/TaskList";
import type { ListEntry } from "../../../../src/core/list-tree";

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

function task(id: string, kind: BoardTask["kind"], title: string, openUrl?: string): BoardTask {
  return {
    id,
    kind,
    service: kind === "merge_request" ? "gitlab" : "github",
    title,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: kind === "issue" ? null : { approval: "none", ci: null, conflict: false },
    sourceKey: "source",
    sourceLabel: "source",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    ...(openUrl === undefined ? {} : { openUrl }),
  };
}

function mount(entries: readonly ListEntry<BoardTask>[], selected = new Set<string>()) {
  host = document.createElement("div");
  document.body.append(host);
  render(
    <TaskList
      entries={entries}
      selected={selected}
      sort={null}
      onSort={() => undefined}
      onToggle={() => undefined}
      onToggleAll={() => undefined}
      onCopy={() => undefined}
    />,
    host,
  );
  return host;
}

describe("TaskList", () => {
  it("リンク列を持たず、タスク名横のコピーアイコンを出す", () => {
    const root = mount([
      { task: task("i1", "issue", "課題", "https://github.com/o/r/issues/1"), depth: 1 },
      { task: task("i2", "issue", "開けない課題"), depth: 1 },
    ]);
    expect([...root.querySelectorAll("thead th")].map((th) => th.textContent)).not.toContain(
      "リンク",
    );
    expect(root.querySelector('button[aria-label="「課題」のリンクをコピー"]')).not.toBeNull();
    expect(root.querySelector('button[aria-label="「開けない課題」のリンクをコピー"]')).toBeNull();
  });

  it("課題の下にPR/MRの子行を出し、コメント由来の関係を知らせる", () => {
    const issue = task("i1", "issue", "課題", "https://github.com/o/r/issues/1");
    const pull = task("p1", "pull_request", "PR", "https://github.com/o/r/pulls/1");
    const root = mount([
      { task: issue, depth: 1 },
      { task: pull, depth: 2, strength: "comment" },
    ]);
    const rows = root.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[1]?.getAttribute("aria-level")).toBe("2");
    expect(rows[1]?.className).toContain("task-list-child");
    expect(rows[1]?.textContent).toContain("PR");
    expect(rows[1]?.textContent).toContain("コメントで言及");
  });

  it("親課題、子課題、PRを3階層で出し、深さを aria-level と見た目の階層に渡す", () => {
    const root = mount([
      { task: task("a", "issue", "親"), depth: 1 },
      { task: task("b", "issue", "子"), depth: 2, parentTaskId: "a" },
      { task: task("p", "pull_request", "孫のPR"), depth: 3, strength: "body", parentTaskId: "b" },
    ]);
    const rows = [...root.querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.getAttribute("aria-level"))).toEqual(["1", "2", "3"]);
    expect(rows.map((row) => row.className)).toEqual([
      "",
      "task-list-child depth-2",
      "task-list-child depth-3",
    ]);
    // 子課題の行は、PRの行と違い、つながりの強さの文を出さない
    expect(rows[1]?.textContent).not.toContain("コメントで言及");
    expect(rows[1]?.querySelector(".task-child-mark")).not.toBeNull();
  });

  it("同じPRが複数の親にあると、IDの選択が両方の子行に反映される", () => {
    const pull = task("p1", "pull_request", "PR", "https://github.com/o/r/pulls/1");
    const root = mount(
      [
        { task: task("i1", "issue", "課題1"), depth: 1 },
        { task: pull, depth: 2, strength: "body" },
        { task: task("i2", "issue", "課題2"), depth: 1 },
        { task: pull, depth: 2, strength: "body" },
      ],
      new Set(["p1"]),
    );
    const checks = [...root.querySelectorAll<HTMLInputElement>("tbody input[type=checkbox]")];
    const pullChecks = checks.filter(
      (input) => input.getAttribute("aria-label") === "「PR」を選ぶ",
    );
    expect(pullChecks).toHaveLength(2);
    expect(pullChecks.every((input) => input.checked)).toBe(true);
  });
});
