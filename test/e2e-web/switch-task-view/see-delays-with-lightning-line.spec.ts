import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  ganttTitles,
  openBoard,
  putProjects,
  refreshAndRedraw,
  writeCsv,
} from "../board-support";

test.describe("switch-task-view/see-delays-with-lightning-line", () => {
  test("今日の縦線とイナズマ線が出て、遅れている棒の属性に「遅れ n 日」が出る。線は切り替えられ、今日の縦線は残る", async ({
    page,
    request,
  }) => {
    const project = unique("イナズマ線");
    const csv = writeCsv([
      { key: "L-1", title: "遅れている", due: daysFromToday(-5) },
      { key: "L-2", title: "期限が先", due: daysFromToday(7) },
      { key: "L-3", title: "終わった", status: "完了", due: daysFromToday(-3) },
      { key: "L-4", title: "日付なし" },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/L", csv }] },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    expect((await ganttTitles(page)).sort()).toEqual(
      ["遅れている", "期限が先", "終わった", "日付なし"].sort(),
    );
    await expect(page.locator(".gantt-today")).toHaveCount(1);
    // 期限のない課題は線に入れない。点は3つ
    const points = await page.locator(".lightning-line polyline").getAttribute("points");
    expect(points?.split(" ")).toHaveLength(3);
    const lateBar = page
      .locator(".gantt-row", { hasText: "遅れている" })
      .locator(".gantt-due-only");
    await expect(page.locator(".lightning-late")).toHaveCount(0);
    await expect(lateBar).toHaveAttribute("title", /遅れ 5 日/);
    await expect(lateBar).toHaveAttribute("aria-label", "遅れ 5 日");
    await expect(page.locator(".gantt-row", { hasText: "遅れている" })).not.toContainText(
      "遅れ 5 日",
    );

    // 見せ方の切り替えとは別の、オンとオフのスイッチ。ガントの上にある
    const toggle = page.locator(".gantt").getByRole("switch", { name: "イナズマ線" });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(page.locator(".lightning-line")).toHaveCount(0);
    await expect(page.locator(".lightning-late")).toHaveCount(0);
    await expect(lateBar).toHaveAttribute("aria-label", "遅れ 5 日");
    await expect(page.locator(".gantt-today")).toHaveCount(1);

    // 状態は保存しない。開き直すと線が出る
    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await expect(page.locator(".lightning-line")).toHaveCount(1);
  });
});
