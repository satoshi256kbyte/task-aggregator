import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { sortListTasks } from "../../src/core/list-sort";
import type { TaskView } from "../../src/core/messages";
import { dateArb } from "../helpers/arbitraries";

function task(id: string, title: string, due: string | null): TaskView {
  return {
    id,
    kind: "issue",
    service: "github",
    title,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due,
    updatedAt: "2026-12-01T00:00:00Z",
    closedAt: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    review: null,
  };
}

test.prop([
  fc.array(fc.tuple(fc.string({ minLength: 1, maxLength: 6 }), fc.option(dateArb, { nil: null })), {
    maxLength: 20,
  }),
])("列の並びは入力順を変えても同じになる", (rows) => {
  const tasks = rows.map(([title, date], index) =>
    task(`${String(index).padStart(2, "0")}-${title}`, title, date),
  );
  const sort = { column: "title" as const, direction: "ascending" as const };
  const expected = sortListTasks(tasks, sort).map((item) => item.id);
  const reversed = sortListTasks([...tasks].reverse(), sort).map((item) => item.id);
  expect(reversed).toEqual(expected);
});
