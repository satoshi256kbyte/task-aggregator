import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, daysAgo, issuesOf, openIssue, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/delete-after-confirmation", () => {
  test("件数を確かめて削除するを選ぶと、対象の課題だけが画面と控えから消え、消した件数と残った件数が出て、元のサービスへは通信しない", async ({
    page,
    request,
  }) => {
    const project = unique("古い課題を削除");
    api = await fakeServices(
      issuesOf("org/stale", () => [
        closedIssue("org/stale", 1, "古い完了1", "2020-01-01"),
        closedIssue("org/stale", 2, "古い完了2", "2020-02-01"),
        openIssue("org/stale", 3, "開いている", "2020-01-01"),
        closedIssue("org/stale", 4, "最近の完了", daysAgo(10)),
      ]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/stale"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(
      ["古い完了1", "古い完了2", "開いている", "最近の完了"].sort(),
    );
    const before = api.count();

    const dialog = await openStaleDialog(page);
    await expect(dialog.getByLabel("日数", { exact: false })).toHaveValue("365");
    await expect(dialog).toContainText("org/stale: 2件");
    await expect(dialog).toContainText("合計: 2件");
    await dialog.getByRole("button", { name: "削除する", exact: true }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "削除しました" })).toHaveText(
      "古い課題を2件削除しました。控えに残った課題は2件です。",
    );
    await expect
      .poll(async () => (await titles(page)).sort())
      .toEqual(["開いている", "最近の完了"].sort());
    expect(api.count()).toBe(before);
  });
});
