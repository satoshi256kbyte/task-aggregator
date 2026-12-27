import { describe, expect, it } from "vitest";
import { makeGanttCalendar } from "../../../src/core/gantt-calendar";

describe("makeGanttCalendar", () => {
  it("年月をまたぐ範囲を全日の列と月のまとまりへ分ける", () => {
    const calendar = makeGanttCalendar(
      { start: "2026-12-30", end: "2027-01-02" },
      "2026-12-31",
      {},
    );

    expect(calendar?.days.map((day) => day.date)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(calendar?.months).toEqual([
      { year: 2026, month: 12, label: "2026年12月", startIndex: 0, dayCount: 2 },
      { year: 2027, month: 1, label: "2027年1月", startIndex: 2, dayCount: 2 },
    ]);
  });

  it("土日、祝日、今日を分類し、説明へ曜日・祝日名・今日を含める", () => {
    const calendar = makeGanttCalendar({ start: "2026-01-01", end: "2026-01-04" }, "2026-01-01", {
      "2026-01-01": "元日",
    });

    expect(
      calendar?.days.map((day) => ({
        date: day.date,
        kind: day.kind,
        holidayName: day.holidayName,
        isToday: day.isToday,
      })),
    ).toEqual([
      { date: "2026-01-01", kind: "holiday", holidayName: "元日", isToday: true },
      { date: "2026-01-02", kind: "weekday", holidayName: null, isToday: false },
      { date: "2026-01-03", kind: "weekend", holidayName: null, isToday: false },
      { date: "2026-01-04", kind: "weekend", holidayName: null, isToday: false },
    ]);
    expect(calendar?.days[0]?.accessibleLabel).toContain("木曜日");
    expect(calendar?.days[0]?.accessibleLabel).toContain("元日");
    expect(calendar?.days[0]?.accessibleLabel).toContain("今日");
  });

  it("祝日表にない年は土日だけを分類する", () => {
    const calendar = makeGanttCalendar(
      { start: "2051-01-01", end: "2051-01-08" },
      "2051-01-01",
      {},
    );

    expect(calendar?.days.find((day) => day.date === "2051-01-07")?.kind).toBe("weekend");
    expect(calendar?.days.find((day) => day.date === "2051-01-08")?.kind).toBe("weekend");
    expect(calendar?.days.every((day) => day.holidayName === null)).toBe(true);
  });

  it("不正な範囲は null にする", () => {
    expect(makeGanttCalendar({ start: "2026-02-30", end: "2026-03-01" }, "2026-02-30", {})).toBe(
      null,
    );
    expect(makeGanttCalendar({ start: "2026-03-02", end: "2026-03-01" }, "2026-03-01", {})).toBe(
      null,
    );
  });
});
