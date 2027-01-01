import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, daysAgo, issuesOf, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/use-updated-date-when-closed-date-is-missing", () => {
  test("完了日が取れない課題は、最後に更新された日を完了日とみなし、新しいものは消えない", async ({
    page,
    request,
  }) => {
    const project = unique("完了日なし");
    api = await fakeServices(
      issuesOf("org/nodate", () => [
        closedIssue("org/nodate", 1, "更新が古い", null, "2020-03-03"),
        closedIssue("org/nodate", 2, "更新が新しい", null, daysAgo(5)),
      ]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/nodate"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText("合計: 1件");
    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => titles(page)).toEqual(["更新が新しい"]);
  });
});
