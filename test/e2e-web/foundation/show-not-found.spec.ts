import { expect, test } from "@playwright/test";

// foundation/show-not-found: 知らない経路を開くと、画面の枠の中で、見つからないことが伝わる。
test.describe("foundation/show-not-found", () => {
  test("知らない経路を開くと、「見つかりません」が出て、ナビゲーションは残る", async ({ page }) => {
    const response = await page.goto("/nothing/here");

    expect(response?.status()).toBe(200);
    await expect(page.getByRole("main")).toContainText("見つかりません");
    await expect(page.getByRole("navigation", { name: "案件の一覧" })).toBeVisible();
  });
});
