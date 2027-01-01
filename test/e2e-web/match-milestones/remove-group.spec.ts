import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { searchBox } from "../filter-tasks/search-support";
import { openSettings } from "../edit-settings/support";
import { openMilestoneProject, startMilestoneFake } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにする
test.describe("match-milestones/remove-group", () => {
  test("設定の「マイルストーンの組」から組を消して保存すると、取りに行かずに、元のマイルストーンごとの候補に戻る", async ({
    page,
    request,
  }) => {
    api = await startMilestoneFake();
    const project = await openMilestoneProject(page, request, "組を消す", [
      { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
    ]);
    const options = page.getByRole("listbox", { name: "候補" }).getByRole("option");
    await searchBox(page).fill("release");
    await expect(options).toHaveCount(0);

    await openSettings(page);
    await page.getByRole("tab", { name: "マイルストーンの組" }).click();
    await expect(page.locator(".milestone-group-row")).toHaveCount(1);
    await page.getByRole("button", { name: "マイルストーンの組 1 を消す" }).click();
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    const before = api.count();

    await page.goto(`/?project=${encodeURIComponent(project)}`);
    await searchBox(page).fill("release");
    await expect(options).toHaveText(["マイルストーン: release-1.2"]);
    await searchBox(page).fill("v1");
    await expect(options).toHaveText(["マイルストーン: v1.2", "マイルストーン: v1.2 リリース"]);
    expect(api.count()).toBe(before);

    // 控えは、元の名前のまま持っている
    const saved = (await (await request.get("/api/settings")).json()) as {
      milestoneGroups: unknown[];
    };
    expect(saved.milestoneGroups).toEqual([]);
  });
});
