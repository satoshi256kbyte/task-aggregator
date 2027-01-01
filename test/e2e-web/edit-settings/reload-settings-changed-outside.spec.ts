import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openSettings, unique } from "./support";

// edit-settings/reload-settings-changed-outside: 設定の画面を開いたまま、別のタブで設定が変わったとき。
// 保存していない変更がなければ読み直し、あれば読み直すか残すかを選べる。外部サービスの API は使わない。
// タブを切り替えて戻ったことは、visibilitychange を送って再現する(Playwright の1つのブラウザでは、タブは見えたままのため)。
async function backToTab(page: Page): Promise<void> {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

async function addProjectAndSave(page: Page, name: string): Promise<void> {
  const start = await page.locator(".project-row").count();
  await page.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
  const row = page.locator(".project-row").nth(start);
  await row.locator("input.project-name").fill(name);
  await row.locator("input.source-url").fill("https://github.com/org/outside");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.locator("#banner")).toHaveText("保存しました");
}

test.describe("edit-settings/reload-settings-changed-outside", () => {
  test("変更がなければ読み直す。あれば選ぶまで入れた内容が消えない", async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await openSettings(first);
    await openSettings(second);

    const outsideName = unique("外で足した");
    await addProjectAndSave(second, outsideName);
    await backToTab(first);
    await expect(first.locator("input.project-name").last()).toHaveValue(outsideName);
    await expect(first.locator("#outside-choice")).toHaveCount(0);

    const draftName = unique("入れている途中");
    await first.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
    await first.locator(".project-row").last().locator("input.project-name").fill(draftName);
    await addProjectAndSave(second, unique("また外で足した"));
    await backToTab(first);
    await expect(first.locator("#outside-choice")).toContainText("設定が別の場所で変わりました");
    await expect(first.locator("input.project-name").last()).toHaveValue(draftName);

    await first.getByRole("button", { name: "読み直す" }).click();
    await expect(first.locator("#outside-choice")).toHaveCount(0);
    const values = await first
      .locator("input.project-name")
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
    expect(values).not.toContain(draftName);
  });

  test("古い版のまま保存すると断られ、選べる。自分の保存では知らせが出ない", async ({
    context,
  }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await openSettings(first);
    await openSettings(second);

    await addProjectAndSave(first, unique("自分で足した"));
    await backToTab(first);
    await expect(first.locator("#outside-choice")).toHaveCount(0);

    await first.getByRole("main").getByRole("button", { name: "案件を足す" }).click();
    const row = first.locator(".project-row").last();
    await row.locator("input.project-name").fill(unique("古い版"));
    await row.locator("input.source-url").fill("https://github.com/org/old");
    // second は first の保存より前に読んだので、読み直してから保存する。これで first の版が古くなる
    await second.reload();
    await second.getByRole("button", { name: "保存", exact: true }).waitFor();
    await addProjectAndSave(second, unique("先に保存"));
    await first.getByRole("button", { name: "保存", exact: true }).click();
    await expect(first.locator("#outside-choice")).toBeVisible();
    await first.getByRole("button", { name: "入れた内容を残す" }).click();
    await first.getByRole("button", { name: "保存", exact: true }).click();
    await expect(first.locator("#banner")).toHaveText("保存しました");
  });
});
