import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  openList,
  putProjects,
  writeCsv,
  waitUntilRefreshed,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refetch-all-tasks/refetch-from-navigation", () => {
  test("ナビゲーションの共通操作で対象件数を確認してから取り直す", async ({ page, request }) => {
    const project = unique("ナビゲーションから取り直し");
    api = await fakeServices(() => ({ status: 200, body: [] }));
    const csv = writeCsv([{ key: "CSV-1", title: "CSVの課題" }]);
    await putProjects(request, [
      {
        name: project,
        sources: [
          "https://github.com/org/nav",
          { url: "https://example.backlog.com/projects/CSV", csv },
        ],
      },
    ]);
    await openList(page, project);

    await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("GitHub API: 1件");
    await expect(dialog).toContainText("Backlog CSV: 1件");
    await expect(dialog).toContainText("置いてあるファイルを読み直すだけ");
    await expect(
      page.locator("main").getByRole("button", { name: "全部の案件を取り直す", exact: true }),
    ).toHaveCount(0);

    await dialog.getByRole("button", { name: "取り直す", exact: true }).click();
    await expect(page.locator(".refreshing")).toContainText("更新中");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await waitUntilRefreshed(page);
  });
});
