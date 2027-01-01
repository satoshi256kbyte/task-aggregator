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
import { historyOption, leaveSearch, openHistory } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("search-history/pick-from-history", () => {
  test("空の検索ボックスにフォーカスすると履歴が出て、選ぶと札と組み合わせ方が置き換わり、すぐ絞られる", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "履歴から選ぶ");
    await pickKeyword(page, "hana", "担当者: hanako");
    await pickKeyword(page, "ui", "タグ: ui");
    await page.getByRole("radio", { name: "すべて(AND)" }).click();
    await leaveSearch(page);
    await page.getByRole("button", { name: "キーワード「担当者: hanako」を外す" }).click();
    await page.getByRole("button", { name: "キーワード「タグ: ui」を外す" }).click();
    expect(await keywordTexts(page)).toEqual([]);

    await openHistory(page);
    await expect(page.getByRole("group", { name: "履歴" })).toContainText("履歴");
    // キーボードだけで、候補と同じように選ぶ
    await page.keyboard.press("Enter");

    expect(await keywordTexts(page)).toEqual(["担当者: hanako", "タグ: ui"]);
    await expect(page.getByRole("radio", { name: "すべて(AND)" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(await titles(page)).toEqual(["一覧を速く", "設定を足す"]);
    await expect(searchBox(page)).toHaveValue("");
  });
});

test.describe("search-history/pick-from-history-while-typing", () => {
  test("文字を入れると、候補の下に、その文字を含む履歴を別の見出しで出す", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "入れながら");
    await pickKeyword(page, "ui", "タグ: ui");
    await leaveSearch(page);
    await page.getByRole("button", { name: "キーワード「タグ: ui」を外す" }).click();

    await searchBox(page).fill("ui");
    const list = page.getByRole("listbox", { name: "候補" });
    await expect(list.getByRole("group", { name: "候補" })).toBeVisible();
    await expect(list.getByRole("group", { name: "履歴" })).toBeVisible();
    await expect(historyOption(page, "タグ: ui、標準")).toBeVisible();
    await searchBox(page).fill("bug");
    await expect(list.getByRole("group", { name: "履歴" })).toHaveCount(0);

    await searchBox(page).fill("ui");
    await historyOption(page, "タグ: ui、標準").click();
    expect(await keywordTexts(page)).toEqual(["タグ: ui"]);
  });
});
