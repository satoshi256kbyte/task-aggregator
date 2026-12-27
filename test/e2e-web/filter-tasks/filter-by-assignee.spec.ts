import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/filter-by-assignee", () => {
  test("担当者を選ぶと、名寄せしたその人のタスクだけが並ぶ。担当が複数のタスクと、表記が違う同じ人のタスクも並ぶ", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "担当者");
    await pickKeyword(page, "山田", "担当者: 山田 太郎");
    expect(await titles(page)).toEqual(["ログインを直す", "一覧を速く", "ログインの PR"]);
  });
});
