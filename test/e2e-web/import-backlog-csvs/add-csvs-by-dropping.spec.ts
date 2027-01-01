import { expect, test } from "@playwright/test";
import { cleanImports, csvPart, importsInput, openImport } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/add-csvs-by-dropping", () => {
  test("落とした CSV が、選んだときと同じ一覧に並ぶ。場所の外へ落としても、ブラウザーは開かない", async ({
    page,
  }) => {
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("picked.csv", "DROPA", [1])]);

    const dataTransfer = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["x"], "dropped-1.csv", { type: "text/csv" }));
      transfer.items.add(new File(["y"], "dropped-2.csv", { type: "text/csv" }));
      return transfer;
    });
    await page.getByTestId("csv-drop").dispatchEvent("drop", { dataTransfer });
    const items = page.locator(".csv-picked li");
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText("dropped-1.csv");

    const prevented = await page.evaluate(() => {
      const event = new DragEvent("drop", { bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await expect(items).toHaveCount(3);
  });
});
