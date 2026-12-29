import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  memberRows,
  nameButton,
  openAssignedProject,
  startMatching,
} from "../match-assignees/support";
import { openSettings, unique } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("edit-settings/save-picked-assignee-spellings", () => {
  test("課題の画面で選んだ表記が文字として新しい行に入り、名前を付けて保存すると既存の保存が1回だけ呼ばれ、課題の画面の担当がその名前になる", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "表記の保存", [
      { title: "GitHub の課題", github: "taro" },
      { title: "Backlog の課題", backlog: "<b>t-yamada</b>" },
    ]);
    api = opened.api;
    const puts: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "PUT" && new URL(req.url()).pathname === "/api/settings") {
        puts.push(req.url());
      }
    });
    await startMatching(page);
    await nameButton(page, "GitHub の課題", "taro").click();
    await nameButton(page, "Backlog の課題", "<b>t-yamada</b>").click();
    await page.getByRole("button", { name: "名寄せを保存", exact: true }).click();
    await page.waitForURL("**/settings");
    await page.getByRole("button", { name: "保存", exact: true }).waitFor();

    // HTML として解釈されず、入力欄の文字として入る
    await expect(page.locator(".member-row b")).toHaveCount(0);
    const name = unique("山田 太郎");
    const row = page.locator(".member-row").last();
    await expect(row.locator("input.member-account")).toHaveCount(2);
    await row.locator("input.member-name").fill(name);
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    await expect(page.locator("#dirty")).toHaveText("");
    expect(puts).toHaveLength(1);

    const saved = (await (await request.get("/api/settings")).json()) as {
      members: { name: string; accounts: string[] }[];
    };
    expect(saved.members).toContainEqual({ name, accounts: ["taro", "<b>t-yamada</b>"] });

    // 取り直さずに、課題の画面の担当が付けた名前になる
    await page.goto(`/?project=${encodeURIComponent(opened.project)}`);
    await page.getByRole("group", { name: "見せ方" }).getByRole("button", { name: "一覧" }).click();
    // 同じ Backlog の取得元を使う別の E2E の課題が控えに残ることがあるので、この E2E の課題の行だけを見る
    for (const title of ["GitHub の課題", "Backlog の課題"]) {
      const row = page.locator("table.task-list tbody tr", { hasText: title });
      await expect(row.locator("td:nth-child(6)")).toHaveText(name);
    }
  });

  test("保存しないで設定の画面を開き直すと、選んだ表記も名前も残らない", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "表記の破棄", [
      { title: "ひとつの課題", github: "discard-me" },
    ]);
    api = opened.api;
    await startMatching(page);
    await nameButton(page, "ひとつの課題", "discard-me").click();
    await page.getByRole("button", { name: "名寄せを保存", exact: true }).click();
    await page.waitForURL("**/settings");
    await page.getByRole("tab", { name: "担当者の対応表" }).click();
    expect((await memberRows(page)).flatMap((r) => r.accounts)).toContain("discard-me");

    // 保存していない変更の確認(beforeunload)を受け入れて開き直す
    page.once("dialog", (dialog) => void dialog.accept());
    await openSettings(page);
    await page.getByRole("tab", { name: "担当者の対応表" }).click();
    // 受け渡しの行も、一時データも残っていないので、対応表は空(ほかに保存した人はいない)
    await expect(page.locator(".member-row")).toHaveCount(0);
    const saved = (await (await request.get("/api/settings")).json()) as { members: unknown[] };
    expect(JSON.stringify(saved.members)).not.toContain("discard-me");
  });
});
