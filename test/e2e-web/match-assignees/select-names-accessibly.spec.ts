import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { openAssignedProject, nameButton, startMatching, memberRows } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("match-assignees/select-names-accessibly", () => {
  test("名寄せの開始から名前の選択、解除、保存まで、キーボードだけでできる。選択中と件数は読み上げの状態で伝わり、解除した名前は渡さない", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "キーボードの名寄せ", [
      { title: "一つ目の課題", github: "alpha" },
      { title: "二つ目の課題", github: "beta" },
    ]);
    api = opened.api;

    await page.getByRole("button", { name: "名寄せ", exact: true }).focus();
    await page.keyboard.press("Enter");
    const save = page.getByRole("button", { name: "名寄せを保存", exact: true });
    await expect(save).toBeDisabled();
    await expect(page.locator(".name-matching-status")).toContainText("選んでいる担当者名は0件");

    const alpha = nameButton(page, "一つ目の課題", "alpha");
    const beta = nameButton(page, "二つ目の課題", "beta");
    await alpha.focus();
    await page.keyboard.press("Enter");
    await expect(alpha).toHaveAttribute("aria-pressed", "true");
    await beta.focus();
    await page.keyboard.press("Space");
    await expect(beta).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".name-matching-status")).toContainText("選んでいる担当者名は2件");

    await alpha.focus();
    await page.keyboard.press("Space");
    await expect(alpha).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".name-matching-status")).toContainText("選んでいる担当者名は1件");

    await save.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/settings");
    expect((await memberRows(page)).at(-1)).toEqual({ name: "", accounts: ["beta"] });
  });

  test("名寄せをやめると、選択を捨てて通常の表示に戻り、設定へは移らない", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "名寄せをやめる", [
      { title: "ひとつの課題", github: "gamma" },
    ]);
    api = opened.api;
    await startMatching(page);
    await nameButton(page, "ひとつの課題", "gamma").click();
    await page.getByRole("button", { name: "名寄せをやめる", exact: true }).click();
    await expect(page.getByRole("button", { name: "名寄せを保存", exact: true })).toHaveCount(0);
    await expect(nameButton(page, "ひとつの課題", "gamma")).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/");
    await startMatching(page);
    await expect(page.getByRole("button", { name: "名寄せを保存", exact: true })).toBeDisabled();
  });
});
