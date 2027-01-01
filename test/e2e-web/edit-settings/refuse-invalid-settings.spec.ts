import { expect, test } from "@playwright/test";
import { openSettings, unique } from "./support";

// edit-settings/refuse-invalid-settings: 形の違う URL や、重なるキー、不正な環境変数の名前を入れて保存を押すと、
// 設定は保存されず、入れた内容は残り、項目の横に理由が出る。直してから保存できる。外部サービスの API は使わない。
test.describe("edit-settings/refuse-invalid-settings", () => {
  test("間違いがあれば何も書かれず、理由が出る。直すと保存できる", async ({ page, request }) => {
    const before: unknown = await (await request.get("/api/settings")).json();
    const name = unique("間違い");
    await openSettings(page);

    const start = await page.locator(".project-row").count();
    await page.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
    const row = page.locator(".project-row").nth(start);
    await row.locator("input.project-name").fill(name);
    await row.locator("input.project-key").fill("lower-case");
    await row.locator("input.source-url").fill("ftp://example.com/x");

    await page.getByRole("tab", { name: "トークンの割り当て" }).click();
    const credentialStart = await page.locator(".credential-row").count();
    await page.getByRole("button", { name: "割り当てを足す" }).click();
    const credential = page.locator(".credential-row").nth(credentialStart);
    await credential.locator("input.credential-prefix").fill("https://github.com/refuse/");
    await credential.locator("input.credential-env").fill("not-upper");

    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toContainText("保存できませんでした");
    await expect(page.locator("#issue-tabs")).toHaveText(
      "間違いのある表: 案件、トークンの割り当て",
    );
    await expect(credential.locator("input.credential-env")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(await (await request.get("/api/settings")).json()).toEqual(before);

    await page.getByRole("tab", { name: "案件" }).click();
    await expect(row.locator("input.project-key")).toHaveValue("lower-case");
    await expect(row.locator(".field-issue")).toContainText([
      "キーは英大文字",
      "URL の形が正しくありません",
    ]);

    await row.locator("input.project-key").fill("");
    await row.locator("input.source-url").fill("https://github.com/org/fixed");
    await page.getByRole("tab", { name: "トークンの割り当て" }).click();
    await credential.locator("input.credential-env").fill("FIXED_TOKEN");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    await expect(page.locator("#issue-tabs")).toHaveCount(0);
  });
});
