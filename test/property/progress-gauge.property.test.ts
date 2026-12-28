import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { computeProgressMetrics } from "../../src/core/progress-gauge";
import type { ProgressInput } from "../../src/core/progress-gauge";
import { burndownInputArb, nearDateArb } from "../helpers/arbitraries";

const progressInputArb = burndownInputArb.map(
  (task) =>
    ({
      ...task,
      assigneeNames: [],
      milestones: [],
    }) satisfies ProgressInput,
);

const inputsArb = fc.array(progressInputArb, { maxLength: 20 });

function withDue(tasks: ProgressInput[], due: string): ProgressInput[] {
  return [
    ...tasks,
    {
      kind: "issue",
      closed: false,
      start: null,
      due,
      closedAt: null,
      updatedAt: "2026-01-01T00:00:00Z",
      assigneeNames: [],
      milestones: [],
    },
  ];
}

test.prop([inputsArb, nearDateArb, nearDateArb])(
  "理想・計画・実績は0件から総件数の間に収まる",
  (tasks, due, today) => {
    const result = computeProgressMetrics(withDue(tasks, due), today);
    expect(result.planned).toBeGreaterThanOrEqual(0);
    expect(result.planned).toBeLessThanOrEqual(result.total);
    expect(result.actual).toBeGreaterThanOrEqual(0);
    expect(result.actual).toBeLessThanOrEqual(result.total);
    if (result.ideal !== null) {
      expect(result.ideal).toBeGreaterThanOrEqual(0);
      expect(result.ideal).toBeLessThanOrEqual(result.total);
    }
  },
);

test.prop([inputsArb, nearDateArb, nearDateArb])(
  "入力の順序を変えても3つの値は変わらない",
  (tasks, due, today) => {
    const base = withDue(tasks, due);
    const reversed = [...base].reverse();
    const first = computeProgressMetrics(base, today);
    const second = computeProgressMetrics(reversed, today);
    expect(second).toEqual(first);
  },
);
