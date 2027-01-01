import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, daysAgo, issuesOf, openIssue, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/return-when-changed-at-source", () => {
  test("消した課題が元で開き直されると、次の更新で戻り、変わっていない課題は戻らない", async ({
    page,
    request,
  }) => {
    const project = unique("元で変わる");
    let reopened = false;
    api = await fakeServices(
      issuesOf("org/back", () =>
        // 更新は前回から変わった課題だけを取るので、2回目は開き直された課題だけが返る
        reopened
          ? [openIssue("org/back", 1, "開き直された", daysAgo(0))]
          : [
              closedIssue("org/back", 1, "開き直される", "2020-01-01"),
              closedIssue("org/back", 2, "そのまま", "2020-01-01"),
            ],
      ),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/back"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => titles(page)).toEqual([]);

    reopened = true;
    await refreshAndRedraw(page);
    expect(await titles(page)).toEqual(["開き直された"]);
  });
});
