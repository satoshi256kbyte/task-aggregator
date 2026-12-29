import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import type { Link } from "../../src/core/links";
import { listEntries } from "../../src/core/list-tree";
import type { TaskView } from "../../src/core/messages";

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

const issueIds = fc.uniqueArray(fc.stringMatching(/^issue-[0-9]+$/), {
  minLength: 1,
  maxLength: 4,
});

test.prop([issueIds])("同じPRが複数課題につながると各課題の子行になる", (ids) => {
  const issues = ids.map((id) => task(id, "issue"));
  const pull = task("pull", "pull_request");
  const links: Link[] = ids.map((issueId) => ({ issueId, branchId: "pull", strength: "body" }));
  const entries = listEntries([...issues, pull], links);
  expect(entries.filter((entry) => entry.task.id === "pull")).toHaveLength(ids.length);
  expect(
    entries.filter((entry) => entry.task.id === "pull").every((entry) => entry.depth === 2),
  ).toBe(true);
});

test.prop([issueIds])("つながった相手が入力にないとPRはトップレベルに残る", (ids) => {
  const issues = ids.map((id) => task(id, "issue"));
  const pull = task("pull", "pull_request");
  const links: Link[] = ids.map((issueId) => ({ issueId, branchId: "missing", strength: "body" }));
  const entries = listEntries([...issues, pull], links);
  expect(entries.find((entry) => entry.task.id === "pull")?.depth).toBe(1);
});
