import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { listRelationships } from "../../src/core/branches";
import type { Link } from "../../src/core/links";
import type { TaskView } from "../../src/core/messages";

const ids = Array.from({ length: 8 }, (_, index) => `id-${String(index)}`);
const issueIds = fc.subarray(ids, { minLength: 1, maxLength: ids.length - 1 });

function task(id: string, kind: TaskView["kind"]): TaskView {
  return {
    id,
    kind,
    service: "github",
    title: id,
    status: "open",
    closed: false,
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

test.prop([issueIds])("一覧関係はタスクの入力順に左右されない", (selectedIssueIds) => {
  const issues = selectedIssueIds.map((id) => task(id, "issue"));
  const pull = task("pull", "pull_request");
  const links: Link[] = selectedIssueIds.map((issueId, index) => ({
    issueId,
    branchId: "pull",
    strength: index % 2 === 0 ? "body" : "comment",
  }));
  const original = listRelationships([...issues, pull], links);
  const shuffled = listRelationships([...issues.reverse(), pull], links);
  expect([...original.entries()]).toEqual([...shuffled.entries()]);
});

const kinds = fc.array(
  fc.constantFrom<TaskView["kind"]>("issue", "pull_request", "merge_request"),
  {
    minLength: 2,
    maxLength: 8,
  },
);

test.prop([kinds])("関係は課題とPR/MRの間だけにできる", (taskKinds) => {
  const tasks = taskKinds.map((kind, index) => task(`id-${String(index)}`, kind));
  const idsByKind = new Map(tasks.map((item) => [item.id, item.kind]));
  const links: Link[] = tasks.flatMap((from, fromIndex) =>
    tasks.slice(fromIndex + 1).map((to) => ({
      issueId: from.id,
      branchId: to.id,
      strength: "body" as const,
    })),
  );
  const relationships = listRelationships(tasks, links);
  for (const entries of relationships.values()) {
    for (const entry of entries) {
      const ownerKind = idsByKind.get(entry.taskId);
      const relatedKind = idsByKind.get(entry.relatedTask.id);
      expect(
        (ownerKind === "issue" && relatedKind !== "issue") ||
          (ownerKind !== "issue" && relatedKind === "issue"),
      ).toBe(true);
    }
  }
});
