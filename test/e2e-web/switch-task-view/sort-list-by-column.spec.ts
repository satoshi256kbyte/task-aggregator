import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { openList, putProjects, refreshAndRedraw } from "../board-support";
import { REPO, startPullRequestFake } from "./pull-request-fixtures";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/sort-list-by-column", () => {
  test("列見出しを押すと昇順、降順、既定順に切り替わる", async ({ page, request }) => {
    const project = unique("列並び");
    api = await startPullRequestFake();
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const header = page.locator("thead th", { hasText: "期限" });
    await page.getByRole("button", { name: "期限を昇順に並べる" }).click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await page.getByRole("button", { name: "期限を降順に並べる" }).click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await page.getByRole("button", { name: "期限を既定順に並べる" }).click();
    await expect(header).toHaveAttribute("aria-sort", "none");
  });
});
