import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { keywordTexts, openSearchProject, searchBox, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/pick-a-keyword-from-suggestions", () => {
  test("文字を入れると、名寄せした担当者、マイルストーン、タグが種類つきで重なりなく候補に出て、Enter で札になる。取りに行かない", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "候補");
    const before = api.count();
    const box = searchBox(page);
    const options = page.getByRole("listbox", { name: "候補" }).getByRole("option");

    // taro と t-yamada は、名寄せしたあとの1人で出る
    await box.fill("山田");
    await expect(options).toHaveText(["担当者: 山田 太郎"]);

    // 件数の多い順。文字を足すほど絞られる
    await box.fill("v");
    await expect(options).toHaveText(["マイルストーン: v1", "マイルストーン: v2"]);
    await box.fill("v2");
    await expect(options).toHaveText(["マイルストーン: v2"]);
    await box.fill("v");
    await box.press("Enter");
    expect(await keywordTexts(page)).toEqual(["マイルストーン: v1"]);
    await expect(box).toHaveValue("");
    expect(await titles(page)).toEqual(["ログインを直す", "一覧を速く"]);

    // 候補がないときの Enter は何もしない
    await box.fill("ない値");
    await expect(page.locator(".search-none")).toHaveText("候補はありません");
    await box.press("Enter");
    expect(await keywordTexts(page)).toEqual(["マイルストーン: v1"]);
    expect(api.count()).toBe(before);
  });
});
