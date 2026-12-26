import { describe, expect, it } from "vitest";
import {
  defaultRange,
  inRange,
  isValidRange,
  localDate,
  shiftRange,
} from "../../../src/core/date-range";

describe("日付の範囲(docs/機能-課題の絞り込み.md、設計 PR #88)", () => {
  it("既定は、今日の14日前から28日後まで(両端を含む)", () => {
    expect(defaultRange("2026-12-26")).toEqual({ start: "2026-12-12", end: "2027-01-23" });
  });

  it("前へと次へは、範囲の日数だけずらす", () => {
    const range = { start: "2026-12-12", end: "2027-01-23" };
    expect(shiftRange(range, 1)).toEqual({ start: "2027-01-24", end: "2027-03-07" });
    expect(shiftRange(range, -1)).toEqual({ start: "2026-10-30", end: "2026-12-11" });
  });

  it("始まりが終わりより後の範囲と、日付でない値は使えない", () => {
    expect(isValidRange({ start: "2026-12-01", end: "2026-12-01" })).toBe(true);
    expect(isValidRange({ start: "2026-12-02", end: "2026-12-01" })).toBe(false);
    expect(isValidRange({ start: "2026-02-30", end: "2026-03-01" })).toBe(false);
    expect(isValidRange({ start: "", end: "2026-03-01" })).toBe(false);
  });

  it("ブラウザーの地域の日付を YYYY-MM-DD にする", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("inRange(範囲にかかる課題)", () => {
  const range = { start: "2026-12-12", end: "2027-01-23" };
  const task = (start: string | null, due: string | null, closed = false) => ({
    start,
    due,
    closed,
  });

  it("開始日から期限までが、範囲と1日でも重なれば当てはまる", () => {
    expect(inRange(task("2026-12-01", "2026-12-12"), range)).toBe(true);
    expect(inRange(task("2027-01-23", "2027-02-01"), range)).toBe(true);
    expect(inRange(task("2026-11-01", "2027-03-01"), range)).toBe(true);
    expect(inRange(task("2027-01-24", "2027-02-01"), range)).toBe(false);
  });

  it("片方の日付だけなら、その1日として扱う", () => {
    expect(inRange(task("2026-12-20", null), range)).toBe(true);
    expect(inRange(task(null, "2027-02-01"), range)).toBe(false);
    expect(inRange(task("2026-12-01", null, true), range)).toBe(false);
  });

  it("期限が範囲より前でも、完了していなければ当てはまる。完了していれば外れる", () => {
    expect(inRange(task(null, "2026-11-01"), range)).toBe(true);
    expect(inRange(task("2026-10-01", "2026-11-01", true), range)).toBe(false);
  });

  it("開始日も期限もない課題は、いつも当てはまる", () => {
    expect(inRange(task(null, null, true), range)).toBe(true);
  });

  it("開始日が期限より後なら、期限の1日として扱う", () => {
    expect(inRange(task("2027-02-01", "2027-01-20"), range)).toBe(true);
    expect(inRange(task("2026-12-20", "2026-12-01", true), range)).toBe(false);
  });
});
