import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { showGantt, showList } from "../board-support";
import { collectOutside } from "../edit-settings/support";
import { memberRows, nameButton, openAssignedProject, startMatching } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("match-assignees/start-from-board", () => {
  const tasks = [
    { title: "GitHub の課題", github: "Hanako" },
    { title: "Backlog の課題", backlog: "hanako " },
    { title: "別の課題", github: "solo" },
  ];

  for (const view of ["ガント", "一覧"] as const) {
    test(`${view}で名寄せを始めて名前を選ぶと、名前を構成する全表記が、設定の対応表の新しい行に入る。外へは通信しない`, async ({
      page,
      request,
    }) => {
      const opened = await openAssignedProject(page, request, "名寄せの開始", tasks);
      api = opened.api;
      if (view === "ガント") await showGantt(page);
      else await showList(page);
      const before = api.count();
      const outside = collectOutside(page, `http://127.0.0.1:${new URL(page.url()).port}`);

      await startMatching(page);
      await expect(page.getByRole("button", { name: "名寄せを保存", exact: true })).toBeDisabled();
      // 自動でまとめた組は、どちらの課題から選んでも、同じ人として選ばれる
      await nameButton(page, "GitHub の課題", "Hanako").click();
      await expect(nameButton(page, "Backlog の課題", "Hanako")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await nameButton(page, "別の課題", "solo").click();
      await page.getByRole("button", { name: "名寄せを保存", exact: true }).click();

      await page.waitForURL("**/settings");
      await expect(page.getByRole("tab", { name: "担当者の対応表" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const rows = await memberRows(page);
      expect(rows.at(-1)).toEqual({ name: "", accounts: ["Hanako", "hanako ", "solo"] });
      await expect(page.locator("#dirty")).toHaveText("保存していない変更があります");
      expect(api.count()).toBe(before);
      expect(outside).toEqual([]);
      // 値は URL に出ない
      expect(page.url()).not.toContain("Hanako");
    });
  }
});
