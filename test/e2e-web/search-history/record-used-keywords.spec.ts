import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  openSearchProject,
  pickKeyword,
  searchBox,
  startSearchFake,
} from "../filter-tasks/search-support";
import { leaveSearch, storedHistory } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("search-history/record-used-keywords", () => {
  test("札のある条件は、検索ボックスから離れたときに、札と組み合わせ方だけを履歴の先頭へ残し、入れかけの文字は残さない", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "履歴を残す");
    expect(await storedHistory(page)).toBeNull();

    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "ui", "タグ: ui");
    await page.getByRole("radio", { name: "すべて(AND)" }).click();
    await searchBox(page).fill("途中の文字");
    await leaveSearch(page);

    const saved = JSON.parse((await storedHistory(page)) ?? "null") as unknown;
    expect(saved).toEqual({
      version: 1,
      entries: [
        {
          match: "all",
          keywords: [
            { kind: "assignee", value: "山田 太郎" },
            { kind: "tag", value: "ui" },
          ],
        },
      ],
    });
    expect(await storedHistory(page)).not.toContain("途中の文字");
  });

  test("同じ条件は、新しい行を足さず、先頭へ移す", async ({ page, request }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "同じ条件");
    await pickKeyword(page, "ui", "タグ: ui");
    await leaveSearch(page);
    await pickKeyword(page, "bug", "タグ: bug");
    await leaveSearch(page);
    await page.getByRole("button", { name: "キーワード「タグ: bug」を外す" }).click();
    await page.getByRole("button", { name: "キーワード「タグ: ui」を外す" }).click();
    await pickKeyword(page, "ui", "タグ: ui");
    await leaveSearch(page);
    const saved = JSON.parse((await storedHistory(page)) ?? "{}") as {
      entries: { keywords: { value: string }[] }[];
    };
    expect(saved.entries.map((e) => e.keywords.map((k) => k.value))).toEqual([
      ["ui"],
      ["ui", "bug"],
    ]);
  });
});
