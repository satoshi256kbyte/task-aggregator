import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/combine-keywords", () => {
  test("違う種類のキーワードはすべてに、同じ種類はどれかに当てはまるものが並ぶ。一覧の札の絞り込みとも、すべてに当てはまるもの", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "組み合わせ");

    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "ui", "タグ: ui");
    expect(await titles(page)).toEqual(["一覧を速く"]);

    // 同じ種類(タグ)を足すと、どれかに当てはまるもの
    await pickKeyword(page, "bug", "タグ: bug");
    expect(await titles(page)).toEqual(["ログインを直す", "ログインの PR", "一覧を速く"]);

    // 一覧の札の絞り込み(状態を読めなかった PR の「不明」)とも、すべてに当てはまるもの
    await page
      .getByRole("group", { name: "札で絞る" })
      .locator("button", { has: page.locator(".tag-name", { hasText: "不明" }) })
      .click();
    expect(await titles(page)).toEqual(["ログインの PR"]);
  });
});
