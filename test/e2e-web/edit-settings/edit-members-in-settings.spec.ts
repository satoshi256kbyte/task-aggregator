import { expect, test } from "@playwright/test";
import { openSettings, unique } from "./support";

// edit-settings/edit-members-in-settings: 担当者の対応表に1人足して保存すると、対応表が書かれる。
// ほかの人と名前が重なるときは、何も書かれず、その名前の横に理由が出る。外部サービスの API は使わない。
// 課題の画面の担当が同じ名前にまとまることは、課題の画面の機能(013)の E2E で確かめる(この機能では、課題の画面がまだない)。
test.describe("edit-settings/edit-members-in-settings", () => {
  test("1人足して保存すると書かれる。名前が重なると何も書かれず、横に理由が出る", async ({
    page,
    request,
  }) => {
    const name = unique("山田");
    await openSettings(page);
    await page.getByRole("tab", { name: "担当者の対応表" }).click();

    const start = await page.locator(".member-row").count();
    await page.getByRole("button", { name: "担当者を足す" }).click();
    const row = page.locator(".member-row").nth(start);
    await row.locator("input.member-name").fill(name);
    await row.locator("input.member-account").fill("taro");
    await row.getByRole("button", { name: /表記を足す/ }).click();
    await row.locator("input.member-account").nth(1).fill("t-yamada");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    const saved = (await (await request.get("/api/settings")).json()) as { members: unknown[] };
    expect(saved.members).toContainEqual({ name, accounts: ["taro", "t-yamada"] });

    await page.getByRole("button", { name: "担当者を足す" }).click();
    const duplicate = page.locator(".member-row").nth(start + 1);
    await duplicate.locator("input.member-name").fill(name);
    await duplicate.locator("input.member-account").fill("other");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toContainText("保存できませんでした");
    await expect(duplicate.locator("input.member-name")).toHaveAttribute("aria-invalid", "true");
    await expect(duplicate.locator(".field-issue")).toContainText("名前が重なっています");
    expect(await (await request.get("/api/settings")).json()).toEqual(saved);
  });
});
