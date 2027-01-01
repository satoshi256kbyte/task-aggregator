import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  startButton,
  taskTitles,
  uniqueHost,
  waitIdle,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/import-in-background", () => {
  test("始めると進み具合が出て、画面を離れても最後まで進み、ナビゲーションにも出る", async ({
    page,
    request,
  }) => {
    const project = unique("裏で取り込む");
    const host = uniqueHost();
    await putProjects(request, [{ name: project, sources: [`https://${host}/projects/BGA`] }]);
    await openImport(page);
    await importsInput(page).setInputFiles([
      csvPart("a.csv", "BGA", [1, 2], "裏"),
      csvPart("b.csv", "BGB", [1]),
    ]);
    await startButton(page).click();
    await expect(page.getByRole("progressbar", { name: "CSV の取り込みの進み具合" })).toBeVisible();
    await expect(page.locator(".csv-count")).toContainText("/2");

    // すぐ離れても、止まらない
    await page.goto("/");
    const done = await waitIdle(request);
    // 取得元のないキーの CSV は選択待ちで残り、ほかは最後まで取り込まれる
    expect(done.done).toBe(1);
    expect(done.waiting).toBe(1);
    expect(await taskTitles(request, project)).toEqual(["裏 1", "裏 2"]);
    await expect(page.getByRole("link", { name: "CSV の取り込み", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "全部の案件を取り直す" })).toBeEnabled();
  });
});
