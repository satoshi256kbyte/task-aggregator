import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/redraw-after-refresh", () => {
  test("終わって課題が変わっていれば描き直すかを確かめ、描き直すと新しい内容が出て、日付の範囲は残る。変わらなければ確かめない", async ({
    page,
    request,
  }) => {
    const project = unique("描き直し");
    let title = "前の題名";
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/redraw/issues?")) {
        return { status: 200, body: [githubIssue("org/redraw", 1, title)] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/redraw"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    // 変わらない更新では、確かめない
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await expect(page.locator(".refreshing")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator(".redraw")).toHaveCount(0);

    await page.getByRole("button", { name: "次へ", exact: true }).click();
    const start = await page.locator(".date-range input[type='date']").nth(0).inputValue();
    title = "新しい題名";
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await expect(page.locator(".redraw")).toContainText("新しい内容があります。描き直しますか", {
      timeout: 20_000,
    });
    expect(await titles(page)).toEqual(["前の題名"]);
    await page.locator(".redraw").getByRole("button", { name: "描き直す" }).click();
    await expect(page.locator("table.task-list")).toContainText("新しい題名");
    await expect(page.locator(".date-range input[type='date']").nth(0)).toHaveValue(start);
  });
});
