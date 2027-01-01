import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { ALL_TITLES, openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/choose-match-mode", () => {
  test("札が2つ以上のときだけ切り替えを出し、標準、すべて、どれかですぐ絞り直し、選んだ方法と件数を読み上げる", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "組み合わせ方");
    const group = page.getByRole("radiogroup", { name: "条件の組み合わせ方" });

    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await expect(group).toHaveCount(0);
    await pickKeyword(page, "hana", "担当者: hanako");
    await pickKeyword(page, "ui", "タグ: ui");
    await expect(group).toBeVisible();
    await expect(group.getByRole("radio", { name: "標準" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // 標準: 違う種類はすべて、同じ種類はどれか
    expect(await titles(page)).toEqual(["一覧を速く", "設定を足す"]);

    await group.getByRole("radio", { name: "すべて(AND)" }).click();
    await expect(group.getByRole("radio", { name: "すべて(AND)" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(await titles(page)).toEqual(["一覧を速く"]);
    await expect(page.locator(".search-announce")).toHaveText("組み合わせ方: すべて。1件");

    await group.getByRole("radio", { name: "どれか(OR)" }).click();
    expect(await titles(page)).toEqual(ALL_TITLES);
    await expect(page.locator(".search-announce")).toHaveText("組み合わせ方: どれか。4件");

    // 札がすべてなくなると標準に戻り、切り替えも消える
    for (const name of ["担当者: 山田 太郎", "担当者: hanako", "タグ: ui"]) {
      await page.getByRole("button", { name: `キーワード「${name}」を外す` }).click();
    }
    await expect(group).toHaveCount(0);
    expect(await titles(page)).toEqual(ALL_TITLES);
  });
});
