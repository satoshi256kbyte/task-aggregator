import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { openSettings } from "../edit-settings/support";
import { assigneeOf, assigneeTipOf, openAssignedProject } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("match-assignees/match-by-similar-name", () => {
  test("大文字小文字と空白だけが違う表記は、文字コード順で一番前の表記の同じ人で出て、ツールチップと名寄せの一覧で元の表記とサービスが分かる", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "自動の名寄せ", [
      { title: "GitHub の課題", github: "Hanako" },
      { title: "Backlog の課題", backlog: "hanako " },
    ]);
    api = opened.api;
    expect(await assigneeOf(page, "GitHub の課題")).toBe("Hanako");
    expect(await assigneeOf(page, "Backlog の課題")).toBe("Hanako");
    const tip = await assigneeTipOf(page, "Backlog の課題");
    expect(tip).toContain("GitHub");
    expect(tip).toContain("Backlog");

    // 自動でまとめた組は、設定の画面の「いまの名寄せ」で確かめられる
    await openSettings(page);
    await page.getByRole("tab", { name: "担当者の対応表" }).click();
    const person = page.locator(".assignee-list li", { hasText: "Hanako" });
    await expect(person.locator(".assignee-auto")).toHaveText("自動でまとめた組");
    await expect(person.locator(".assignee-spellings")).toContainText("Hanako(GitHub)");
    await expect(person.locator(".assignee-spellings")).toContainText("(Backlog)");
  });
});
