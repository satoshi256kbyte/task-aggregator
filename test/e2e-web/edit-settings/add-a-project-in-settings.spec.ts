import { expect, test } from "@playwright/test";
import { collectOutside, openSettings, unique } from "./support";

// edit-settings/add-a-project-in-settings: 設定の画面で案件を足して保存すると、案件の一覧に並ぶ。
// 保存しただけでは、管理ツールへは取りに行かない。外部サービスの API は使わない。
// コンテナを作り直しても残ることは、CI の image ジョブが確かめる(ここでは、ページを開き直して確かめる)。
test.describe("edit-settings/add-a-project-in-settings", () => {
  test("名前、キー、取得元の URL を入れて保存すると、案件の一覧に並び、開き直しても残る", async ({
    page,
    baseURL,
  }) => {
    const name = unique("新しい案件");
    const outside = collectOutside(page, baseURL ?? "");
    await openSettings(page);

    await page.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
    const last = page.locator(".project-row").last();
    await last.locator("input.project-name").fill(name);
    await last.locator("input.source-url").fill("https://github.com/org/repo");
    await expect(page.locator("#dirty")).toHaveText("保存していない変更があります");

    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    await expect(page.locator("#dirty")).toHaveText("");
    await expect(page.getByRole("navigation", { name: "案件の一覧" })).toContainText(name);

    await page.reload();
    await page.getByRole("button", { name: "保存", exact: true }).waitFor();
    await expect(page.locator("input.project-name").last()).toHaveValue(name);
    expect(outside).toEqual([]);
  });

  test("保存しないで離れようとすると、ブラウザの確認が出る", async ({ page }) => {
    await openSettings(page);
    await page.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
    let dialogType = "";
    page.on("dialog", (dialog) => {
      dialogType = dialog.type();
      void dialog.dismiss();
    });
    await page.locator(".project-row").last().locator("input.project-name").fill("保存しない");
    await page.goto("/").catch(() => undefined);
    expect(dialogType).toBe("beforeunload");
  });
});
