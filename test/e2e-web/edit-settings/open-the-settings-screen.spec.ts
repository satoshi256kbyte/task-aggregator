import { expect, test } from "@playwright/test";
import { collectOutside, openSettings } from "./support";

// edit-settings/open-the-settings-screen: ナビゲーションから設定の画面を開くと、今の設定が並ぶ。
// 開いただけでは設定は変わらず、管理ツールへも取りに行かない。外部サービスの API は使わない。
test.describe("edit-settings/open-the-settings-screen", () => {
  test("ナビゲーションから開くと、設定の画面が1つだけ出て、今の設定が並ぶ。開いただけでは何も変わらない", async ({
    page,
    request,
    baseURL,
  }) => {
    const before: unknown = await (await request.get("/api/settings")).json();
    const outside = collectOutside(page, baseURL ?? "");

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .getByRole("link", { name: "設定" })
      .click();

    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { name: "設定", exact: true })).toHaveCount(1);
    await expect(page.getByRole("tab", { name: "案件" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#dirty")).toHaveText("");

    // もう一度押しても、同じ画面が1つだけ
    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .getByRole("link", { name: "設定" })
      .click();
    await expect(page.getByRole("heading", { name: "設定", exact: true })).toHaveCount(1);

    expect(await (await request.get("/api/settings")).json()).toEqual(before);
    expect(outside).toEqual([]);
  });

  test("キーボードでタブを切り替えられる", async ({ page }) => {
    await openSettings(page);
    await page.getByRole("tab", { name: "トークンの割り当て" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: "トークンの割り当て" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
