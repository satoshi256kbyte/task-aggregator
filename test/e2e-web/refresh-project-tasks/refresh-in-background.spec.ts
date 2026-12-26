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

test.describe("refresh-project-tasks/refresh-in-background", () => {
  test("更新を押すと裏で取りに行き、処理中の印と終わった取得元の数が出て、そのあいだも前の内容で操作できる", async ({
    page,
    request,
  }) => {
    const project = unique("裏の更新");
    let delayMs = 0;
    api = await fakeServices((req) => {
      for (const repo of ["slow1", "slow2"]) {
        if (req.url.startsWith(`/repos/org/${repo}/issues?`)) {
          return { status: 200, delayMs, body: [githubIssue(`org/${repo}`, 1, `${repo} の課題`)] };
        }
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/slow1", "https://github.com/org/slow2"] },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    delayMs = 3000;
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await expect(page.locator(".refreshing")).toHaveText("更新中 0/2");
    await expect(page.getByRole("button", { name: "更新", exact: true })).toBeDisabled();
    // 処理中も、前の内容のまま見て、絞り込みを変えられる
    expect((await titles(page)).sort()).toEqual(["slow1 の課題", "slow2 の課題"]);
    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await expect(page.locator(".date-range input[type='date']").nth(0)).not.toHaveValue("");
    await expect(page.locator(".refreshing")).toHaveText("更新中 1/2", { timeout: 10_000 });

    // ほかのタブで開いても、処理中の印が出る
    const other = await page.context().newPage();
    await openBoard(other, project);
    await expect(other.locator(".refreshing")).toBeVisible();
    await other.close();

    await waitUntilRefreshed(page);
    await expect(page.getByRole("button", { name: "更新", exact: true })).toBeEnabled();
  });
});
