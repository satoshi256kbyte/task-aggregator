import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { ganttLayoutIn } from "../../src/core/gantt";
import { dateArb } from "../helpers/arbitraries";

const rangeArb = fc
  .tuple(dateArb, dateArb)
  .map(([a, b]) => (a <= b ? { start: a, end: b } : { start: b, end: a }));
const taskArb = fc.record({
  start: fc.option(dateArb, { nil: null }),
  due: fc.option(dateArb, { nil: null }),
});

test.prop([fc.array(taskArb, { maxLength: 20 }), rangeArb])(
  "どの棒も、範囲の中(0〜100%)に収まり、入力と同じ数と順番の行を返す",
  (tasks, range) => {
    const layout = ganttLayoutIn(tasks, range);
    expect(layout.rows).toHaveLength(tasks.length);
    for (const row of layout.rows) {
      if (row.kind === "none") continue;
      expect(row.left).toBeGreaterThanOrEqual(0);
      expect(row.width).toBeGreaterThan(0);
      expect(row.left + row.width).toBeLessThanOrEqual(100 + 1e-9);
    }
  },
);
