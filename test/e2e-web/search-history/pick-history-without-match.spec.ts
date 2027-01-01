import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { keywordTexts, openSearchProject, startSearchFake } from "../filter-tasks/search-support";
import { historyOption, openHistory, seedHistory, storedHistory } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("search-history/pick-history-without-match", () => {
  test("いまの範囲にない値の履歴を選ぶと、札は出て、当てはまる課題がないと伝え、履歴は消えない", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await seedHistory(page, [
      { match: "by-kind", keywords: [{ kind: "tag", value: "別の案件の札" }] },
    ]);
    await openSearchProject(page, request, "範囲にない");
    await openHistory(page);
    await historyOption(page, "タグ: 別の案件の札、標準").click();

    expect(await keywordTexts(page)).toEqual(["タグ: 別の案件の札"]);
    await expect(page.locator(".empty")).toContainText("キーワードに当てはまる課題はありません");
    expect(await storedHistory(page)).toContain("別の案件の札");
  });
});
