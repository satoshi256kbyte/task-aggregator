import { describe, expect, it } from "vitest";
import { nextListSort, sortListTasks } from "../../../src/core/list-sort";
import type { TaskView } from "../../../src/core/messages";

function task(id: string, over: Partial<TaskView> = {}): TaskView {
  return {
    id,
    kind: "issue",
    service: "github",
    title: id,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    updatedAt: "2026-12-01T00:00:00Z",
    closedAt: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    review: null,
    ...over,
  };
}

describe("sortListTasks", () => {
  it("種類はサービス、種類の順に並べる", () => {
    const tasks = [
      task("mr", { service: "gitlab", kind: "merge_request" }),
      task("gh", { service: "github", kind: "pull_request" }),
      task("backlog", { service: "backlog" }),
    ];
    expect(
      sortListTasks(tasks, { column: "kind", direction: "ascending" }).map((item) => item.id),
    ).toEqual(["backlog", "gh", "mr"]);
  });

  it("空欄は降順でも最後に残し、同値は期限とIDで決める", () => {
    const tasks = [
      task("b", { assigneeNames: [], due: "2026-12-02" }),
      task("a", { assigneeNames: ["山田"], due: "2026-12-01" }),
      task("c", { assigneeNames: [], due: null }),
    ];
    expect(
      sortListTasks(tasks, { column: "assignee", direction: "descending" }).map((item) => item.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("取得元、開始日、期限の列で空欄を最後にする", () => {
    const tasks = [
      task("empty", { sourceLabel: "", start: null, due: null }),
      task("filled", { sourceLabel: "repo", start: "2026-12-01", due: "2026-12-02" }),
    ];
    expect(
      sortListTasks(tasks, { column: "source", direction: "ascending" }).map((item) => item.id),
    ).toEqual(["filled", "empty"]);
    expect(
      sortListTasks(tasks, { column: "start", direction: "ascending" }).map((item) => item.id),
    ).toEqual(["filled", "empty"]);
    expect(
      sortListTasks(tasks, { column: "due", direction: "descending" }).map((item) => item.id),
    ).toEqual(["filled", "empty"]);
  });
  it("既定順と、列の昇順・降順を循環する", () => {
    expect(nextListSort(null, "title")).toEqual({ column: "title", direction: "ascending" });
    expect(nextListSort({ column: "title", direction: "ascending" }, "title")).toEqual({
      column: "title",
      direction: "descending",
    });
    expect(nextListSort({ column: "title", direction: "descending" }, "title")).toBeNull();
    expect(nextListSort({ column: "title", direction: "descending" }, "due")).toEqual({
      column: "due",
      direction: "ascending",
    });
  });
});
