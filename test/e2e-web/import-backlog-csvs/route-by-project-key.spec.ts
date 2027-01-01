import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { collectOutside, unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  resultRow,
  startButton,
  taskTitles,
  uniqueHost,
  waitFinished,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/route-by-project-key", () => {
  test("プロジェクトキーの同じ取得元へ、選ぶ画面なしで自動で入り、課題が CSV の中身になる", async ({
    page,
    request,
    baseURL,
  }) => {
    const outside = collectOutside(page, baseURL ?? "");
    const first = unique("振り分け1");
    const second = unique("振り分け2");
    const host = uniqueHost();
    await putProjects(request, [
      { name: first, sources: [`https://${host}/projects/RTA`] },
      { name: second, sources: [`https://${host}/projects/rtb`] },
    ]);
    await openImport(page);
    await importsInput(page).setInputFiles([
      csvPart("a.csv", "RTA", [1, 2], "甲"),
      csvPart("b.csv", "RTB", [7], "乙"),
    ]);
    await startButton(page).click();
    await waitFinished(page);

    await expect(page.locator("fieldset")).toHaveCount(0);
    await expect(resultRow(page, "a.csv")).toContainText("取り込み済み");
    await expect(resultRow(page, "a.csv")).toContainText(first);
    await expect(resultRow(page, "b.csv")).toContainText(second);
    expect(await taskTitles(request, first)).toEqual(["甲 1", "甲 2"]);
    expect(await taskTitles(request, second)).toEqual(["乙 7"]);

    // CSV にない課題は外れる
    await importsInput(page).setInputFiles([csvPart("c.csv", "RTA", [2], "丙")]);
    await page.getByRole("button", { name: "結果を閉じる" }).click();
    await importsInput(page).setInputFiles([csvPart("c.csv", "RTA", [2], "丙")]);
    await startButton(page).click();
    await waitFinished(page);
    expect(await taskTitles(request, first)).toEqual(["丙 2"]);
    expect(outside).toEqual([]);
  });
});
