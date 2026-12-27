import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  openList,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
  titles,
  writeCsv,
} from "../board-support";

test.describe("filter-tasks/move-date-range", () => {
  test("前へと次へで範囲の幅のままずれ、今日で既定に戻る。開き直すと既定に戻る", async ({
    page,
    request,
  }) => {
    const project = unique("日付の移動");
    const csv = writeCsv([
      { key: "M-1", title: "今週", due: daysFromToday(3) },
      { key: "M-2", title: "次の範囲", due: daysFromToday(50) },
      { key: "M-3", title: "前の範囲の完了", status: "完了", due: daysFromToday(-30) },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/M", csv }] },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);
    expect(await titles(page)).toEqual(["今週"]);

    const inputs = page.locator(".date-range input[type='date']");
    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await expect(inputs.nth(0)).toHaveValue(daysFromToday(29));
    await expect(inputs.nth(1)).toHaveValue(daysFromToday(71));
    // ガントの横軸も、動かした範囲になる
    await showGantt(page);
    await expect(page.locator(".gantt-range")).toHaveText(
      `${daysFromToday(29)} 〜 ${daysFromToday(71)}`,
    );
    await showList(page);
    // 「今週」は完了していないので、範囲より前でも遅れとして出る
    expect((await titles(page)).sort()).toEqual(["今週", "次の範囲"].sort());

    await page.getByRole("button", { name: "前へ", exact: true }).click();
    await page.getByRole("button", { name: "前へ", exact: true }).click();
    await expect(inputs.nth(0)).toHaveValue(daysFromToday(-57));
    expect(await titles(page)).toEqual(["前の範囲の完了"]);

    await page.getByRole("button", { name: "今日", exact: true }).click();
    await expect(inputs.nth(0)).toHaveValue(daysFromToday(-14));

    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await page.reload();
    await expect(page.locator(".date-range input[type='date']").nth(0)).toHaveValue(
      daysFromToday(-14),
    );
  });
});
