// @vitest-environment jsdom
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardTask } from "../../../../src/core/messages";
import { TaskList } from "../../../../src/web/board/TaskList";
import type { Link } from "../../../../src/core/links";

let host: HTMLElement | undefined;
afterEach(() => {
  if (host !== undefined) render(null, host);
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

function mount(tasks: readonly BoardTask[], links: readonly Link[] = []) {
  host = document.createElement("div");
  document.body.append(host);
  render(
    <TaskList
      tasks={tasks}
      links={links}
      selected={new Set()}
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
      task("i1", "issue", "課題", "https://github.com/o/r/issues/1"),
      task("i2", "issue", "開けない課題"),
    ]);
    expect([...root.querySelectorAll("thead th")].map((th) => th.textContent)).not.toContain(
      "リンク",
    );
    expect(root.querySelector('button[aria-label="「課題」のリンクをコピー"]')).not.toBeNull();
    expect(root.querySelector('button[aria-label="「開けない課題」のリンクをコピー"]')).toBeNull();
  });

  it("課題とPR/MRの双方に、見えている相手の関係をリンクで出す", () => {
    const issue = task("i1", "issue", "課題", "https://github.com/o/r/issues/1");
    const pull = task("p1", "pull_request", "PR", "https://github.com/o/r/pulls/1");
    const root = mount([issue, pull], [{ issueId: "i1", branchId: "p1", strength: "comment" }]);
    expect(root.querySelectorAll(".task-relationship-title")).toHaveLength(2);
    expect(
      root.querySelectorAll('.task-relationship-title[rel="noopener noreferrer"]'),
    ).toHaveLength(2);
    expect(root.textContent).toContain("コメントで言及");
  });
});
