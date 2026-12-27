import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { daysFromToday, showList, titles } from "../board-support";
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

test.describe("filter-tasks/reset-when-reopened", () => {
  test("キーワードを選んだままページを開き直すと、キーワードはなくなり、日付の範囲も既定に戻る", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    const project = await openSearchProject(page, request, "開き直す");
    await pickKeyword(page, "v1", "マイルストーン: v1");
    await page.getByRole("button", { name: "次へ", exact: true }).click();

    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await keywordTexts(page)).toEqual([]);
    await expect(page.locator(".date-range input[type='date']").nth(0)).toHaveValue(
      daysFromToday(-14),
    );
    expect(await titles(page)).toEqual(ALL_TITLES);
  });
});
