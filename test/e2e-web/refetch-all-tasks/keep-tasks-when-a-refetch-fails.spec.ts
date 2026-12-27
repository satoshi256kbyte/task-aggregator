import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  titles,
  waitUntilRefreshed,
} from "../board-support";
import { refetchAndRedraw } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refetch-all-tasks/keep-tasks-when-a-refetch-fails", () => {
  test("取り直しに失敗した取得元の課題は消えずに残り、ほかの取得元は取り直され、失敗が伝わる", async ({
    page,
    request,
  }) => {
    const project = unique("取り直しの失敗");
    let fail = false;
    let title = "1回目";
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/flaky/issues?")) {
        return fail
          ? { status: 500, body: {} }
          : { status: 200, body: [githubIssue("org/flaky", 1, "残る課題")] };
      }
      if (req.url.startsWith("/repos/org/fine/issues?")) {
        return { status: 200, body: [githubIssue("org/fine", 1, title)] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/flaky", "https://github.com/org/fine"] },
    ]);
    await openList(page, project);
    await refetchAndRedraw(page);

    fail = true;
    title = "2回目";
    await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "取り直す", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await expect(page.locator(".redraw")).toContainText("org/flaky", { timeout: 20_000 });
    await waitUntilRefreshed(page);
    expect((await titles(page)).sort()).toEqual(["2回目", "残る課題"].sort());
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText("org/flaky");
  });
});
