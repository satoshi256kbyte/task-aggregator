import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import {
  ALL_TITLES,
  keywordTexts,
  openSearchProject,
  pickKeyword,
  startSearchFake,
} from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/remove-a-keyword", () => {
  test("キーワードの札を外すと、残りのキーワードで絞られ、すべて外すと全部が並ぶ", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "札を外す");
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "ui", "タグ: ui");
    expect(await titles(page)).toEqual(["一覧を速く"]);

    await page.getByRole("button", { name: "キーワード「タグ: ui」を外す" }).click();
    expect(await keywordTexts(page)).toEqual(["担当者: 山田 太郎"]);
    expect(await titles(page)).toEqual(["ログインを直す", "一覧を速く", "ログインの PR"]);

    await page.getByRole("button", { name: "キーワード「担当者: 山田 太郎」を外す" }).click();
    expect(await keywordTexts(page)).toEqual([]);
    expect(await titles(page)).toEqual(ALL_TITLES);
  });
});
