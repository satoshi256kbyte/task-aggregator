import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  openList,
  putProjects,
  refreshAndRedraw,
  titles,
  writeCsv,
} from "../board-support";
import { closedIssue, daysInput, issuesOf, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/skip-csv-sources", () => {
  test("CSV の取得元は件数の一覧に出ず、課題も消えない。API で取る取得元だけが対象になる", async ({
    page,
    request,
  }) => {
    const project = unique("CSV は対象外");
    api = await fakeServices(
      issuesOf("org/mixed", () => [closedIssue("org/mixed", 1, "API の古い完了", "2020-01-01")]),
    );
    const csv = writeCsv([{ key: "CSV-1", title: "CSV の古い完了", status: "完了" }]);
    await putProjects(request, [
      {
        name: project,
        sources: [
          { url: "https://example.backlog.com/projects/CSV", csv },
          "https://github.com/org/mixed",
        ],
      },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(["API の古い完了", "CSV の古い完了"].sort());

    const dialog = await openStaleDialog(page);
    // CSV の更新日は2026年。どの日に動かしても古くなるよう、日数は1にする
    await daysInput(page).fill("1");
    await expect(dialog).toContainText("org/mixed: 1件");
    await expect(dialog).toContainText("合計: 1件");
    await expect(dialog.locator(".refetch-summary li")).toHaveCount(2);
    await expect(dialog).not.toContainText("CSV:");
    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => titles(page)).toEqual(["CSV の古い完了"]);
  });
});
