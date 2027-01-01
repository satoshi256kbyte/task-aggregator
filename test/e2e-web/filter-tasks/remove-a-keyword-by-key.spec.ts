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

test.describe("filter-tasks/remove-a-keyword-by-key", () => {
  test("札のボタンで Delete を押すと、その札だけが外れ、フォーカスは次の札、なければ前の札、なければ入力欄へ移る", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "キーで外す");
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "v1", "マイルストーン: v1");
    await pickKeyword(page, "ui", "タグ: ui");
    expect(await titles(page)).toEqual(["一覧を速く"]);

    const remove = (name: string) =>
      page.getByRole("button", { name: `キーワード「${name}」を外す` });
    await remove("担当者: 山田 太郎").focus();
    await page.keyboard.press("Delete");
    expect(await keywordTexts(page)).toEqual(["マイルストーン: v1", "タグ: ui"]);
    await expect(remove("マイルストーン: v1")).toBeFocused();
    await expect(page.locator(".search-announce")).toHaveText(
      "担当者 山田 太郎 を外しました。残り2件",
    );

    await remove("タグ: ui").focus();
    await page.keyboard.press("Backspace");
    await expect(remove("マイルストーン: v1")).toBeFocused();
    await page.keyboard.press("Delete");
    expect(await keywordTexts(page)).toEqual([]);
    await expect(searchBox(page)).toBeFocused();
    expect((await titles(page)).length).toBe(4);
  });
});
