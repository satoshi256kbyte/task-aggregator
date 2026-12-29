import { describe, expect, it } from "vitest";
import { listEntries } from "../../../src/core/list-tree";
import type { Link } from "../../../src/core/links";
import type { TaskView } from "../../../src/core/messages";

function task(id: string, kind: TaskView["kind"]): TaskView {
  return {
    id,
    kind,
    service: "github",
    title: id,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    review: null,
  };
}

const link = (issueId: string, branchId: string, strength: Link["strength"] = "body"): Link => ({
  issueId,
  branchId,
  strength,
});

describe("listEntries", () => {
  it("課題の直下にPR/MRをID順で置く", () => {
    const entries = listEntries(
      [task("i1", "issue"), task("p2", "pull_request"), task("p1", "pull_request")],
      [link("i1", "p2"), link("i1", "p1", "comment")],
    );
    expect(entries.map((entry) => [entry.task.id, entry.depth, entry.strength])).toEqual([
      ["i1", 1, undefined],
      ["p1", 2, "comment"],
      ["p2", 2, "body"],
    ]);
  });

  it("複数の課題につながるPRは各課題の下に出し、平らな表示では重複しない", () => {
    const tasks = [task("i1", "issue"), task("i2", "issue"), task("p1", "pull_request")];
    const links = [link("i1", "p1"), link("i2", "p1")];
    expect(listEntries(tasks, links).map((entry) => entry.task.id)).toEqual([
      "i1",
      "p1",
      "i2",
      "p1",
    ]);
    expect(listEntries(tasks, links, true).map((entry) => entry.task.id)).toEqual([
      "i1",
      "i2",
      "p1",
    ]);
  });

  it("親課題が見えなければPRをトップレベルに残す", () => {
    const entries = listEntries([task("p1", "pull_request")], [link("missing", "p1")]);
    expect(entries).toEqual([{ task: task("p1", "pull_request"), depth: 1 }]);
  });
});
