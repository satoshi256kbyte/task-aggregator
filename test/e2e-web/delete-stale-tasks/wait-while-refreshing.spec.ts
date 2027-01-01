import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  openList,
  putProjects,
  refreshAndRedraw,
  waitUntilRefreshed,
} from "../board-support";
import { closedIssue, issuesOf, staleButton } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/wait-while-refreshing", () => {
  test("更新中は古い課題を削除を押せず、終わったあとで押せる", async ({ page, request }) => {
    const project = unique("更新中は削除しない");
    let delayMs = 0;
    const handler = issuesOf("org/wait", () => [closedIssue("org/wait", 1, "課題", "2020-01-01")]);
    api = await fakeServices((req) => {
      const res = handler(req);
      return res === undefined ? undefined : { ...res, delayMs };
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/wait"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    await expect(staleButton(page)).toBeEnabled();

    delayMs = 2500;
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await expect(page.locator(".refreshing")).toBeVisible();
    await expect(staleButton(page)).toBeDisabled();
    await waitUntilRefreshed(page);
    await expect(staleButton(page)).toBeEnabled();
  });
});
