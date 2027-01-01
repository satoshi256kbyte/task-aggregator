import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  resultRow,
  startButton,
  taskTitles,
  uniqueHost,
  waitIdle,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/choose-when-key-is-shared", () => {
  test("キーが重なる CSV だけが選択待ちになり、選ぶと取り込まれ、同じキーの CSV には使い回される", async ({
    page,
    request,
  }) => {
    const one = unique("共有1");
    const two = unique("共有2");
    const hostOne = uniqueHost();
    const hostTwo = uniqueHost();
    await putProjects(request, [
      { name: one, sources: [`https://${hostOne}/projects/SHRD`] },
      { name: two, sources: [`https://${hostTwo}/projects/SHRD`] },
    ]);
    await openImport(page);
    await importsInput(page).setInputFiles([
      csvPart("s1.csv", "SHRD", [1], "一つ目"),
      csvPart("s2.csv", "SHRD", [2], "二つ目"),
    ]);
    await startButton(page).click();
    await waitIdle(request);

    const first = page.locator("fieldset", { hasText: "s1.csv" });
    await expect(first).toBeVisible();
    await expect(first.getByRole("radio")).toHaveCount(3);
    await expect(first).toContainText(`${two}、${hostTwo}、SHRD`);
    expect(await taskTitles(request, two)).toEqual([]);

    // 選ぶまで、課題は変わらない。選んだあとの取り込みは、同じキーの2つ目を聞き直さない
    await first.getByRole("radio", { name: new RegExp(hostTwo) }).check();
    await page.getByRole("button", { name: "選んで進める" }).click();
    await expect(page.locator("fieldset")).toHaveCount(0);
    // 2つとも選んだ取得元へ向き、同じ取得元なので、新しい1つだけが使われる
    await expect(resultRow(page, "s1.csv")).toContainText(two);
    await expect(resultRow(page, "s2.csv")).toContainText(two);
    await expect(page.locator(".csv-results tbody tr", { hasText: "取り込み済み" })).toHaveCount(1);
    await expect(page.locator(".csv-results tbody tr", { hasText: "使わなかった" })).toHaveCount(1);
    expect((await taskTitles(request, two)).length).toBe(1);
    expect(await taskTitles(request, one)).toEqual([]);
  });
});
