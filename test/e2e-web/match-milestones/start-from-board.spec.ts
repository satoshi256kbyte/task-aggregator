import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { showGantt, showList } from "../board-support";
import { collectOutside } from "../edit-settings/support";
import {
  groupRows,
  milestoneButton,
  openMilestoneProject,
  startMilestoneFake,
  startMilestoneMatching,
} from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにする
test.describe("match-milestones/start-from-board", () => {
  for (const view of ["ガント", "一覧"] as const) {
    test(`${view}で名寄せの種類にマイルストーンを選び、2つ選んで保存すると、設定の「マイルストーンの組」に新しい行が入り、題を付けて保存できる。外へは通信しない`, async ({
      page,
      request,
    }) => {
      api = await startMilestoneFake();
      const project = await openMilestoneProject(page, request, "マイルストーンの名寄せ");
      if (view === "ガント") await showGantt(page);
      else await showList(page);
      const before = api.count();
      const outside = collectOutside(page, `http://127.0.0.1:${new URL(page.url()).port}`);
      const puts: string[] = [];
      page.on("request", (req) => {
        if (req.method() === "PUT" && new URL(req.url()).pathname === "/api/settings") {
          puts.push(req.url());
        }
      });

      await startMilestoneMatching(page);
      const save = page.getByRole("button", { name: "名寄せを保存", exact: true });
      await expect(save).toBeDisabled();
      await milestoneButton(page, "ログインを直す", "v1.2 リリース").click();
      // 組は2つ以上の名前が要るので、まだ保存できない
      await expect(save).toBeDisabled();
      await milestoneButton(page, "一覧を速く", "release-1.2").click();
      await expect(page.locator(".name-matching-status")).toContainText(
        "選んでいるマイルストーン名は2件",
      );
      await expect(save).toBeEnabled();
      await save.click();

      await page.waitForURL("**/settings");
      await expect(page.getByRole("tab", { name: "マイルストーンの組" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect((await groupRows(page)).at(-1)).toEqual({
        name: "",
        milestones: ["v1.2 リリース", "release-1.2"],
      });
      await expect(page.locator("#dirty")).toHaveText("保存していない変更があります");
      // 値は URL に出ない
      expect(page.url()).not.toContain("release");

      await page.locator("input.milestone-group-name").last().fill("v1.2");
      await page.getByRole("button", { name: "保存", exact: true }).click();
      await expect(page.locator("#banner")).toHaveText("保存しました");
      await expect(page.locator("#dirty")).toHaveText("");
      expect(puts).toHaveLength(1);
      const saved = (await (await request.get("/api/settings")).json()) as {
        milestoneGroups: { name: string; milestones: string[] }[];
      };
      expect(saved.milestoneGroups).toEqual([
        { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
      ]);
      expect(api.count()).toBe(before);
      expect(outside).toEqual([]);
      expect(project).not.toBe("");
    });
  }

  test("選んだ名前を解除すると渡さず、名寄せをやめると設定へは移らない。キーボードだけでも選べる", async ({
    page,
    request,
  }) => {
    api = await startMilestoneFake();
    await openMilestoneProject(page, request, "マイルストーンの名寄せを解く");
    await page.getByRole("button", { name: "名寄せ", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("radio", { name: "マイルストーン", exact: true }).focus();
    await page.keyboard.press("Space");

    const first = milestoneButton(page, "ログインを直す", "v1.2 リリース");
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(first).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "名寄せをやめる", exact: true }).click();
    await expect(page.getByRole("button", { name: "名寄せを保存", exact: true })).toHaveCount(0);
    await expect(page).not.toHaveURL(/settings/);
  });
});
