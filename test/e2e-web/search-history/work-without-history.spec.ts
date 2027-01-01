import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import {
  keywordTexts,
  openSearchProject,
  pickKeyword,
  searchBox,
  startSearchFake,
} from "../filter-tasks/search-support";
import { leaveSearch } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("search-history/work-without-history", () => {
  test("localStorage が例外になっても、絞り込み、組み合わせ方、キーでの外し方は動き、履歴の見出しもエラーも出ない", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("denied");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openSearchProject(page, request, "履歴なし");

    await searchBox(page).click();
    await expect(page.getByRole("group", { name: "履歴" })).toHaveCount(0);
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "ui", "タグ: ui");
    await page.getByRole("radio", { name: "すべて(AND)" }).click();
    expect(await titles(page)).toEqual(["一覧を速く"]);
    await leaveSearch(page);

    await page.getByRole("button", { name: "キーワード「担当者: 山田 太郎」を外す" }).focus();
    await page.keyboard.press("Delete");
    expect(await keywordTexts(page)).toEqual(["タグ: ui"]);
    await searchBox(page).click();
    await expect(page.getByRole("group", { name: "履歴" })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
