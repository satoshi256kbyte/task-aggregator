import { expect, test } from "@playwright/test";
import {
  daysFromToday,
  openBoard,
  putProjects,
  refreshAndRedraw,
  writeCsv,
} from "../board-support";
import { unique } from "../edit-settings/support";

test.describe("switch-task-view/read-gantt-calendar", () => {
  test("年月と日の見出し、土日祝日、今日の印をガントで確認する", async ({ page, request }) => {
    const project = unique("ガントカレンダー");
    const csv = writeCsv([
      { key: "CAL-1", title: "月またぎ", start: "2026-12-30", due: "2027-01-02" },
      { key: "CAL-2", title: "今日", due: daysFromToday(0) },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/CAL", csv }] },
    ]);

    const holidayRequests: string[] = [];
    page.on("request", (outgoing) => {
      if (outgoing.url().toLowerCase().includes("holiday")) holidayRequests.push(outgoing.url());
    });

    await openBoard(page, project);
    await refreshAndRedraw(page);

    const dateInputs = page.locator(".date-range input[type='date']");
    await dateInputs.nth(0).fill("2026-12-30");
    await dateInputs.nth(1).fill("2027-01-02");
    await expect(page.locator(".gantt-calendar-month")).toHaveText(["2026年12月", "2027年1月"]);
    await expect(page.locator(".gantt-calendar-days [role='columnheader']")).toHaveCount(4);
    await expect(page.locator(".gantt-calendar-days [role='columnheader']").nth(1)).toHaveAttribute(
      "aria-label",
      /木曜日|金曜日|土曜日|日曜日/,
    );

    await dateInputs.nth(0).fill("2027-01-01");
    await dateInputs.nth(1).fill("2027-01-03");
    const headers = page.locator(".gantt-calendar-days [role='columnheader']");
    await expect(headers.nth(0)).toHaveClass(/gantt-calendar-holiday/);
    await expect(headers.nth(0)).toHaveAttribute("title", /元日/);
    await expect(headers.nth(2)).toHaveClass(/gantt-calendar-weekend/);
    await expect(page.locator(".gantt-track .gantt-calendar-day").nth(0)).toHaveClass(
      /gantt-calendar-holiday/,
    );

    await dateInputs.nth(0).fill(daysFromToday(-1));
    await dateInputs.nth(1).fill(daysFromToday(1));
    await expect(page.locator(".gantt-calendar-today").first()).toHaveAttribute(
      "aria-label",
      /今日/,
    );
    await expect(page.locator(".gantt-today")).toHaveCount(1);
    expect(holidayRequests).toEqual([]);
  });
});
