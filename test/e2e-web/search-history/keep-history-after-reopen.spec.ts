import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  ALL_TITLES,
  keywordTexts,
  openSearchProject,
  pickKeyword,
  searchBox,
  startSearchFake,
} from "../filter-tasks/search-support";
import { showList, titles } from "../board-support";
import { leaveSearch, openHistory, historyOption } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("search-history/keep-history-after-reopen", () => {
  test("開き直すと札はなくなるが、履歴は残り、別のブラウザーの画面には出ない", async ({
    page,
    request,
    browser,
  }) => {
    api = await startSearchFake();
    const project = await openSearchProject(page, request, "開き直しても");
    await pickKeyword(page, "v1", "マイルストーン: v1");
    await leaveSearch(page);

    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await keywordTexts(page)).toEqual([]);
    expect(await titles(page)).toEqual(ALL_TITLES);
    await openHistory(page);
    await historyOption(page, "マイルストーン: v1、標準").click();
    expect(await keywordTexts(page)).toEqual(["マイルストーン: v1"]);

    // 別のコンテキスト(別のブラウザーのつもり)には出ない
    const other = await browser.newContext();
    try {
      const otherPage = await other.newPage();
      await otherPage.goto(page.url());
      await otherPage.getByRole("heading", { level: 2, name: project }).waitFor();
      await searchBox(otherPage).click();
      await expect(otherPage.getByRole("group", { name: "履歴" })).toHaveCount(0);
    } finally {
      await other.close();
    }
  });
});
