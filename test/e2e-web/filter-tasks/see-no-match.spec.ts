import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { openSearchProject, pickKeyword, searchBox, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/see-no-match", () => {
  test("当てはまる課題がない組み合わせでは、何も並ばず、キーワードを外すよう伝える。候補のない文字では、候補がないと伝える", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "当てはまらない");
    await pickKeyword(page, "hanako", "担当者: hanako");
    await pickKeyword(page, "bug", "タグ: bug");
    expect(await titles(page)).toEqual([]);
    await expect(page.locator("table.task-list")).toHaveCount(0);
    await expect(page.locator(".empty")).toHaveText(
      "キーワードに当てはまる課題はありません。キーワードの札を外してください。",
    );

    await searchBox(page).fill("どこにもない");
    // 並びの select の option と取り違えないよう、候補の一覧に絞って数える
    await expect(page.getByRole("listbox", { name: "候補" })).toHaveCount(0);
    await expect(page.locator(".search-none")).toHaveText("候補はありません");
  });
});
