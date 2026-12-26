import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { defaultRange, inRange, isValidRange, shiftRange } from "../../src/core/date-range";
import { dateArb } from "../helpers/arbitraries";

const rangeArb = fc
  .tuple(dateArb, dateArb)
  .map(([a, b]) => (a <= b ? { start: a, end: b } : { start: b, end: a }));

test.prop([rangeArb])("前へと次へを往復すると、元の範囲に戻る", (range) => {
  expect(shiftRange(shiftRange(range, 1), -1)).toEqual(range);
  expect(shiftRange(shiftRange(range, -1), 1)).toEqual(range);
});

test.prop([rangeArb])("ずらしても範囲の日数は変わらず、使える範囲のまま", (range) => {
  const span = (r: { start: string; end: string }) => Date.parse(r.end) - Date.parse(r.start);
  const next = shiftRange(range, 1);
  expect(isValidRange(next)).toBe(true);
  expect(span(next)).toBe(span(range));
  expect(next.start > range.end).toBe(true);
});

test.prop([dateArb])("既定の範囲は、いつも使える範囲で、今日を含む", (today) => {
  const range = defaultRange(today);
  expect(isValidRange(range)).toBe(true);
  expect(range.start <= today && today <= range.end).toBe(true);
});

test.prop([rangeArb, fc.option(dateArb, { nil: null }), dateArb])(
  "完了していない課題は、期限が範囲の終わりまでにあれば、必ず当てはまる",
  (range, start, due) => {
    if (due > range.end) return;
    expect(inRange({ start, due, closed: false }, range)).toBe(true);
  },
);

test.prop([rangeArb, fc.option(dateArb, { nil: null }), fc.option(dateArb, { nil: null })])(
  "範囲の終わりより後の日付だけを持つ課題は、当てはまらない",
  (range, start, due) => {
    const dates = [start, due].filter((d): d is string => d !== null);
    if (dates.length === 0 || dates.some((d) => d <= range.end)) return;
    expect(inRange({ start, due, closed: false }, range)).toBe(false);
  },
);
