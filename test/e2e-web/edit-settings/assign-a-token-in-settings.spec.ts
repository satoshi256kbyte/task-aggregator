import { expect, test } from "@playwright/test";
import { openSettings } from "./support";
import { E2E_PRESENT_TOKEN_NAME, E2E_PRESENT_TOKEN_VALUE } from "../env";

// edit-settings/assign-a-token-in-settings: 設定の画面でトークンの割り当てを足すと、環境変数に値があるかだけが出る。
// サーバーには、playwright.config.ts で、ダミーの値を入れた環境変数を1つだけ渡している。外部サービスの API は使わない。
test.describe("edit-settings/assign-a-token-in-settings", () => {
  test("保存すると「ある」「ない」が出る。入れている途中は「保存すると分かります」。値はどこにも出ない", async ({
    page,
    request,
  }) => {
    await openSettings(page);
    await page.getByRole("tab", { name: "トークンの割り当て" }).click();

    const start = await page.locator(".credential-row").count();
    await page.getByRole("button", { name: "割り当てを足す" }).click();
    const present = page.locator(".credential-row").nth(start);
    await present.locator("input.credential-prefix").fill("https://github.com/e2e-present/");
    await present.locator("input.credential-env").fill(E2E_PRESENT_TOKEN_NAME);
    await expect(present.locator(".credential-presence")).toHaveText("保存すると分かります");

    await page.getByRole("button", { name: "割り当てを足す" }).click();
    const absent = page.locator(".credential-row").nth(start + 1);
    await absent.locator("input.credential-prefix").fill("https://github.com/e2e-absent/");
    await absent.locator("input.credential-env").fill("E2E_ABSENT_TOKEN");

    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    await expect(present.locator(".credential-presence")).toHaveText("ある");
    await expect(absent.locator(".credential-presence")).toHaveText("ない");

    await page.reload();
    await page.getByRole("button", { name: "保存", exact: true }).waitFor();
    await page.getByRole("tab", { name: "トークンの割り当て" }).click();
    await expect(page.locator(".credential-presence").filter({ hasText: "ある" })).not.toHaveCount(
      0,
    );

    expect(await page.content()).not.toContain(E2E_PRESENT_TOKEN_VALUE);
    for (const path of ["/api/settings", "/api/env-presence"]) {
      expect(await (await request.get(path)).text()).not.toContain(E2E_PRESENT_TOKEN_VALUE);
    }
    await expect(page.locator("input[type='password']")).toHaveCount(0);
  });
});
