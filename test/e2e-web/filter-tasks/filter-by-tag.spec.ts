import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/filter-by-tag", () => {
  test("タグを選ぶと、そのタグを持つタスクだけが並ぶ。タグを複数持つタスクも並ぶ", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "タグ");
    await pickKeyword(page, "ui", "タグ: ui");
    expect(await titles(page)).toEqual(["一覧を速く", "設定を足す"]);
  });
});
