import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
  showList,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("view-project-tasks/view-pull-requests-of-a-project", () => {
  test("PR/MRだけを一覧で見て、案件の全部へ戻せる", async ({ page, request }) => {
    const project = unique("PRMRだけ");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/pr/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/pr", 1, "通常の課題"),
            {
              ...githubIssue("org/pr", 2, "プルリクエスト"),
              pull_request: { merged_at: null },
              draft: false,
            },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/pr/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/pr"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const before = api.count();

    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .getByRole("link", { name: "PR/MR", exact: true })
      .click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await expect(
      page.getByRole("group", { name: "見せ方" }).getByRole("button", { name: "一覧" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("table.task-list tbody tr")).toHaveCount(1);
    expect(await titles(page)).toEqual(["プルリクエスト"]);
    expect(page.url()).toContain("pulls=only");
    expect(api.count()).toBe(before);
    await expect(
      page.getByRole("status").filter({ hasText: "PR/MR だけを見せています" }),
    ).toBeVisible();

    // 案件の全部へ戻る
    await page.getByRole("main").getByRole("link", { name: "案件の全部を見る" }).click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect((await titles(page)).sort()).toEqual(["プルリクエスト", "通常の課題"].sort());

    // ガントチャートを選ぶと、PR/MR だけの絞り込みは外れる
    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .getByRole("link", { name: "PR/MR", exact: true })
      .click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await page
      .getByRole("group", { name: "見せ方" })
      .getByRole("button", { name: "ガント" })
      .click();
    expect(page.url()).not.toContain("pulls=only");
    await showList(page);
    expect((await titles(page)).sort()).toEqual(["プルリクエスト", "通常の課題"].sort());
    expect(api.count()).toBe(before);
  });
});
