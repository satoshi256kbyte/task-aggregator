import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, issuesOf, openIssue, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/keep-open-tasks", () => {
  test("開いている課題は、どれだけ古くても、件数に入らず、消えない", async ({ page, request }) => {
    const project = unique("開いている課題");
    api = await fakeServices(
      issuesOf("org/open", () => [
        openIssue("org/open", 1, "古い開いている課題", "2019-01-01"),
        closedIssue("org/open", 2, "古い完了済み", "2020-01-01"),
      ]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/open"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText("合計: 1件");
    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => titles(page)).toEqual(["古い開いている課題"]);
  });
});
