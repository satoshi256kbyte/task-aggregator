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
  waitUntilRefreshed,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/keep-tasks-when-a-service-fails", () => {
  test("認証に失敗した取得元は前回の課題のまま残り、ほかの取得元は新しくなり、失敗が取得元ごとに伝わる", async ({
    page,
    request,
  }) => {
    const project = unique("失敗");
    let fail = false;
    let okTitle = "ok 1回目";
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/bad/issues?")) {
        return fail
          ? { status: 401, body: {} }
          : { status: 200, body: [githubIssue("org/bad", 1, "残る課題")] };
      }
      if (req.url.startsWith("/repos/org/good/issues?")) {
        return { status: 200, body: [githubIssue("org/good", 1, okTitle)] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/bad", "https://github.com/org/good"] },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    fail = true;
    okTitle = "ok 2回目";
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await expect(page.locator(".refreshing")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator(".redraw")).toContainText("org/bad");
    await waitUntilRefreshed(page);
    expect((await titles(page)).sort()).toEqual(["ok 2回目", "残る課題"].sort());
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText("org/bad");
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText("401");
    await expect(
      page
        .getByRole("navigation", { name: "案件の一覧" })
        .getByRole("img", { name: "前回の取得が失敗しました" }),
    ).toHaveCount(1);
  });
});
