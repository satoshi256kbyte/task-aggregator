import { expect, test } from "@playwright/test";
import { cleanImports, csvPart, importsInput, openImport, startButton, waitIdle } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

// 30分で捨てる動きは、待たずにユニットで、時計を進めて確かめる(docs/品質.md)
test.describe("import-backlog-csvs/keep-waiting-csvs-while-away", () => {
  test("選ばずに離れても、選択待ちが残り、ナビゲーションに出続け、戻って選べる", async ({
    page,
    request,
    context,
  }) => {
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("away.csv", "AWAYQ", [1])]);
    await startButton(page).click();
    await waitIdle(request);

    await page.goto("/");
    await expect(page.locator(".csv-import-waiting")).toContainText("選択待ち 1件");
    await page.reload();
    await expect(page.locator(".csv-import-waiting")).toContainText("選択待ち 1件");
    const other = await context.newPage();
    await other.goto("/");
    await expect(other.locator(".csv-import-waiting")).toContainText("選択待ち 1件");

    await openImport(page);
    const waiting = page.locator("fieldset", { hasText: "away.csv" });
    await waiting.getByRole("radio", { name: "取り込まない" }).check();
    await page.getByRole("button", { name: "選んで進める" }).click();
    await expect(page.locator("fieldset")).toHaveCount(0);
  });
});
