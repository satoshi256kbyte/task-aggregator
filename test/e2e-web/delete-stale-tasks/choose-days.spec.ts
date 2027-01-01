import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, daysAgo, daysInput, issuesOf, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/choose-days", () => {
  test("日数を変えると件数が出し直され、範囲外の日数では理由が出て削除するが出ず、何も消さない", async ({
    page,
    request,
  }) => {
    const project = unique("日数を選ぶ");
    api = await fakeServices(
      issuesOf("org/days", () => [
        closedIssue("org/days", 1, "10日前", daysAgo(10)),
        closedIssue("org/days", 2, "400日前", daysAgo(400)),
        closedIssue("org/days", 3, "800日前", daysAgo(800)),
        closedIssue("org/days", 4, "3700日前", daysAgo(3700)),
      ]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/days"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText("合計: 3件");
    await daysInput(page).fill("5");
    await expect(dialog).toContainText("合計: 4件");
    await daysInput(page).fill("500");
    await expect(dialog).toContainText("合計: 2件");
    await daysInput(page).fill("3650");
    // 件数が出し直されてから、ボタンを確かめる(古い件数のボタンが残っているあいだに通らないため)
    await expect(dialog).toContainText("合計: 1件");
    await expect(dialog.getByRole("button", { name: "削除する" })).toBeVisible();

    for (const bad of ["0", "3651", "1.5", ""]) {
      await daysInput(page).fill(bad);
      await expect(dialog.getByRole("alert")).toContainText("1〜3650の整数");
      await expect(dialog.getByRole("button", { name: "削除する" })).toHaveCount(0);
    }
    await dialog.getByRole("button", { name: "やめる", exact: true }).click();
    expect((await titles(page)).sort()).toEqual(
      ["10日前", "400日前", "800日前", "3700日前"].sort(),
    );
  });
});
