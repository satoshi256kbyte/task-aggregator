import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  openBoard,
  putProjects,
  refreshAndRedraw,
  writeCsv,
} from "../board-support";

test.describe("switch-task-view/see-burndown-chart", () => {
  test("バーンダウンを選ぶと、残りの課題の件数の実線と理想の線が凡例つきで出て、日付の範囲を動かしても変わらない", async ({
    page,
    request,
  }) => {
    const project = unique("バーンダウン");
    const csv = writeCsv([
      { key: "B-1", title: "残っている", start: daysFromToday(-5), due: daysFromToday(5) },
      { key: "B-2", title: "これも残っている", start: daysFromToday(-4), due: daysFromToday(9) },
      // CSV には完了日がないので、最後に更新された日に完了したとみなす
      {
        key: "B-3",
        title: "終わった",
        status: "完了",
        start: daysFromToday(-5),
        due: daysFromToday(1),
      },
      // 日付の範囲(今日の14日前から28日後)の外でも、バーンダウンには数える
      { key: "B-4", title: "ずっと先", start: daysFromToday(40), due: daysFromToday(60) },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/B", csv }] },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    await page
      .getByRole("group", { name: "見せ方" })
      .getByRole("button", { name: "バーンダウン" })
      .click();
    const chart = page.locator("svg.burndown-chart");
    const label = `バーンダウンチャート。期間 ${daysFromToday(-5)} から ${daysFromToday(60)}、総件数 4 件、今日の残り 3 件`;
    await expect(chart).toHaveAttribute("aria-label", label);
    await expect(chart.locator("polyline.burndown-actual")).toHaveCount(1);
    await expect(chart.locator("polyline.burndown-ideal")).toHaveCount(1);
    await expect(page.locator(".burndown-legend li")).toHaveText(["実際の残り", "理想"]);
    await expect(page.locator(".burndown-note")).toHaveText(
      "完了日が取れないため、最後に更新された日に完了したとみなした課題: 1件",
    );

    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await expect(chart).toHaveAttribute("aria-label", label);
  });
});
