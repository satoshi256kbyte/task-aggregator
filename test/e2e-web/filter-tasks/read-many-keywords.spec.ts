import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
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

test.describe("filter-tasks/read-many-keywords", () => {
  test("札を5つ以上選んでも、札は折り返して読め、入力欄は文字を入れられる幅を保ち、種類は文字で付く", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "多い札");
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    await pickKeyword(page, "hana", "担当者: hanako");
    await pickKeyword(page, "v1", "マイルストーン: v1");
    await pickKeyword(page, "v2", "マイルストーン: v2");
    await pickKeyword(page, "ui", "タグ: ui");
    await pickKeyword(page, "bug", "タグ: bug");

    expect((await keywordTexts(page)).length).toBe(6);
    // 種類は色だけでなく文字で付く
    for (const text of await keywordTexts(page))
      expect(text).toMatch(/^(担当者|マイルストーン|タグ): /);

    const area = await page.locator(".search").boundingBox();
    const input = await searchBox(page).boundingBox();
    expect(input?.width ?? 0).toBeGreaterThanOrEqual(120);
    for (const chip of await page.locator(".keyword").all()) {
      const box = await chip.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        (area?.x ?? 0) + (area?.width ?? 0) + 1,
      );
    }
    // 札が増えても、ほかの操作は押せる
    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await searchBox(page).fill("文字");
    await expect(searchBox(page)).toHaveValue("文字");
  });
});
