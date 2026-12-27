import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { expect } from "vitest";
import { makeGanttCalendar } from "../../src/core/gantt-calendar";
import { dateArb } from "../helpers/arbitraries";

// 2つの日付を別々に選ぶと、範囲が数十年(数万列)になり、1回の確かめが遅くなる。
// 画面で選ぶ範囲を十分に超える2年までにする
const MAX_RANGE_DAYS = 731;
const orderedRangeArb = fc
  .tuple(dateArb, fc.integer({ min: 0, max: MAX_RANGE_DAYS }))
  .map(([start, length]) => ({
    start,
    end: new Date(Date.parse(`${start}T00:00:00Z`) + length * 86_400_000)
      .toISOString()
      .slice(0, 10),
  }));

test.prop([orderedRangeArb, dateArb])(
  "日付列は範囲を連続して覆い、年月のまとまりも列を隙間なく覆う",
  (range, today) => {
    const calendar = makeGanttCalendar(range, today, {});
    expect(calendar).not.toBeNull();
    if (calendar === null) return;

    expect(calendar.days[0]?.date).toBe(range.start);
    expect(calendar.days.at(-1)?.date).toBe(range.end);
    expect(calendar.days).toHaveLength(
      Math.round(
        (Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) /
          86_400_000,
      ) + 1,
    );
    expect(calendar.months.reduce((sum, month) => sum + month.dayCount, 0)).toBe(
      calendar.days.length,
    );
    for (let index = 1; index < calendar.days.length; index += 1) {
      const previous = calendar.days[index - 1];
      const current = calendar.days[index];
      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      if (previous === undefined || current === undefined) continue;
      expect(Date.parse(`${previous.date}T00:00:00Z`)).toBe(
        Date.parse(`${current.date}T00:00:00Z`) - 86_400_000,
      );
    }
  },
);

test.prop([orderedRangeArb, dateArb])(
  "同じ日付範囲と祝日表からは同じ分類を返す",
  (range, today) => {
    expect(makeGanttCalendar(range, today, {})).toEqual(makeGanttCalendar(range, today, {}));
  },
);
