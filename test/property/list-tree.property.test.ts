import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import type { Link } from "../../src/core/links";
import { listEntries } from "../../src/core/list-tree";
import type { TaskView } from "../../src/core/messages";

function task(id: string, kind: TaskView["kind"], parentId: string | null = null): TaskView {
  return {
    id,
    kind,
    service: "github",
    title: id,
    status: "open",
    closed: false,
    parentId,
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

/** 親の番号の配列。i 番目の課題の親が j 番目(自分自身や範囲外も含む) */
const parentsArb = fc.array(fc.option(fc.integer({ min: 0, max: 9 }), { nil: null }), {
  minLength: 1,
  maxLength: 10,
});

const issuesOf = (parents: readonly (number | null)[]): TaskView[] =>
  parents.map((parent, index) =>
    task(
      `i${String(index).padStart(2, "0")}`,
      "issue",
      parent === null ? null : `i0${String(parent)}`,
    ),
  );

test.prop([parentsArb, fc.boolean()])(
  "どんな親の関係でも有限で、すべての課題が最上位か子課題として1回ずつ出る(深さは2まで)",
  (parents, hideChildren) => {
    const issues = issuesOf(parents);
    const entries = listEntries(issues, [], false, hideChildren);
    for (const entry of entries) expect(entry.depth).toBeLessThanOrEqual(2);
    const shown = entries.map((entry) => entry.task.id);
    expect(new Set(shown).size).toBe(shown.length);
    const tops = entries.filter((entry) => entry.depth === 1).map((entry) => entry.task.id);
    if (!hideChildren) expect([...shown].sort()).toEqual(issues.map((i) => i.id).sort());
    // 子課題を隠しても、最上位の課題は同じ
    const all = listEntries(issues, [], false, false).filter((entry) => entry.depth === 1);
    expect(tops).toEqual(all.map((entry) => entry.task.id));
  },
);

test.prop([parentsArb, fc.integer()])(
  "入力の順番を入れ替えても、各課題の深さと親は同じ",
  (parents, seed) => {
    const issues = issuesOf(parents);
    const shuffled = [...issues].sort(
      (a, b) => ((a.id.charCodeAt(2) * 31 + seed) % 7) - ((b.id.charCodeAt(2) * 31 + seed) % 7),
    );
    const describeOf = (items: TaskView[]) =>
      Object.fromEntries(
        listEntries(items, []).map((entry) => [
          entry.task.id,
          `${String(entry.depth)}:${entry.parentTaskId ?? ""}`,
        ]),
      );
    expect(describeOf(shuffled)).toEqual(describeOf(issues));
  },
);

test.prop([parentsArb])("同じ入力は、いつも同じ並びになる", (parents) => {
  const issues = issuesOf(parents);
  expect(listEntries(issues, [])).toEqual(listEntries(issues, []));
});
