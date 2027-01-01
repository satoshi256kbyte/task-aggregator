import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import { cleanImports, csvPart, openImport, uniqueHost, waitIdle } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/operate-by-keyboard", () => {
  test("Tab と Space と Enter だけで、選び、始め、選択待ちを選び、結果を閉じられる", async ({
    page,
    request,
  }) => {
    await putProjects(request, [
      { name: unique("キーボード"), sources: [`https://${uniqueHost()}/projects/KBDA`] },
    ]);
    await openImport(page);
    const pickButton = page.getByRole("button", { name: "ファイルを選ぶ", exact: true });
    await pickButton.focus();
    const chooser = page.waitForEvent("filechooser");
    await page.keyboard.press("Space");
    await (await chooser).setFiles([csvPart("a.csv", "KBDA", [1]), csvPart("z.csv", "KBDZ", [1])]);
    await expect(page.locator(".csv-picked li")).toHaveCount(2);

    const start = page.getByRole("button", { name: "取り込みを始める", exact: true });
    await start.focus();
    await page.keyboard.press("Enter");
    await waitIdle(request);

    // 始めたとき、選択待ちが出たとき、終わったときの文が、role=status に出る
    await expect(page.locator(".csv-status")).toContainText("選択待ちが1件あります");
    await expect(page.getByRole("progressbar", { name: "CSV の取り込みの進み具合" })).toBeVisible();
    await page.getByRole("button", { name: "選ぶ場所へ" }).press("Enter");
    await expect(page.getByRole("heading", { name: /取り込み先を選ぶ CSV/ })).toBeFocused();

    const radio = page.locator("fieldset", { hasText: "z.csv" }).getByRole("radio").last();
    await radio.focus();
    await page.keyboard.press("Space");
    await expect(radio).toBeChecked();
    await page.getByRole("button", { name: "選んで進める" }).press("Enter");
    await expect(page.locator("fieldset")).toHaveCount(0);

    await page.getByRole("button", { name: "結果を閉じる" }).press("Enter");
    await expect(page.locator(".csv-results")).toHaveCount(0);
  });
});
