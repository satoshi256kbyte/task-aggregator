import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, daysAgo, issuesOf, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/nothing-to-delete", () => {
  test("対象がないときは、0件と出て、削除するは出ない", async ({ page, request }) => {
    const project = unique("対象なし");
    api = await fakeServices(
      issuesOf("org/none", () => [closedIssue("org/none", 1, "最近の完了", daysAgo(3))]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/none"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText("対象の課題は0件です");
    await expect(dialog.getByRole("button", { name: "削除する" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "やめる", exact: true }).click();
    expect(await titles(page)).toEqual(["最近の完了"]);
  });
});
