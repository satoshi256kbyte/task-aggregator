import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import {
  keywordTexts,
  openSearchProject,
  pickKeyword,
  searchBox,
  startSearchFake,
} from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/remove-last-keyword-with-backspace", () => {
  test("入力欄が空のときの Backspace は最後の札を外してフォーカスを残し、文字があるときは文字を消すだけ", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "Backspace");
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "ui", "タグ: ui");
    expect(await titles(page)).toEqual(["一覧を速く"]);

    await searchBox(page).click();
    await searchBox(page).fill("ab");
    await page.keyboard.press("Backspace");
    await expect(searchBox(page)).toHaveValue("a");
    expect(await keywordTexts(page)).toEqual(["担当者: 山田 太郎", "タグ: ui"]);

    await page.keyboard.press("Backspace");
    await expect(searchBox(page)).toHaveValue("");
    expect(await keywordTexts(page)).toEqual(["担当者: 山田 太郎", "タグ: ui"]);

    await page.keyboard.press("Backspace");
    expect(await keywordTexts(page)).toEqual(["担当者: 山田 太郎"]);
    await expect(searchBox(page)).toBeFocused();
    await expect(page.locator(".search-announce")).toHaveText("タグ ui を外しました。残り1件");
    expect(await titles(page)).toEqual(["ログインを直す", "ログインの PR", "一覧を速く"]);

    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    expect(await keywordTexts(page)).toEqual([]);
  });
});
