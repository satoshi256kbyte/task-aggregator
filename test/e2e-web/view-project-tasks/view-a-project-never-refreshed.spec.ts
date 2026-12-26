import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openBoard, putProjects } from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("view-project-tasks/view-a-project-never-refreshed", () => {
  test("一度も更新していない案件では、取りに行かず、空の画面と更新を押すよう伝える文が出る", async ({
    page,
    request,
  }) => {
    const project = unique("未取得");
    api = await fakeServices(() => undefined);
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/never"] }]);
    await openBoard(page, project);
    await expect(page.getByText("課題がまだありません。更新を押してください。")).toBeVisible();
    await expect(page.locator(".last-refreshed")).toHaveText("未取得の取得元があります");
    await expect(page.locator("table.task-list")).toHaveCount(0);
    expect(api.count()).toBe(0);
  });
});
