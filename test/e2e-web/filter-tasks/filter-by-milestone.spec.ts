import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/filter-by-milestone", () => {
  test("マイルストーンを選ぶと、そのマイルストーンのタスクだけが並ぶ", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "マイルストーン");
    await pickKeyword(page, "v2", "マイルストーン: v2");
    expect(await titles(page)).toEqual(["設定を足す"]);
  });
});
