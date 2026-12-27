import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  showList,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("view-project-tasks/view-one-connection-of-a-project", () => {
  test("取得元を選ぶとその取得元の課題だけが出て、案件の全部に戻せる", async ({
    page,
    request,
  }) => {
    const project = unique("1取得元");
    api = await fakeServices((req) => {
      for (const repo of ["front", "api"]) {
        if (req.url.startsWith(`/repos/org/${repo}/issues?`)) {
          return { status: 200, body: [githubIssue(`org/${repo}`, 1, `${repo} の課題`)] };
        }
        if (req.url.startsWith(`/repos/org/${repo}/issues/comments`))
          return { status: 200, body: [] };
      }
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/front", "https://github.com/org/api"] },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(["api の課題", "front の課題"]);

    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .locator("li", { hasText: project })
      .getByRole("link", { name: "org/api", exact: true })
      .click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await titles(page)).toEqual(["api の課題"]);
    await expect(page.locator(".service-toggles")).toHaveCount(0);

    await page.getByRole("link", { name: "案件の全部を見る" }).click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect((await titles(page)).sort()).toEqual(["api の課題", "front の課題"]);
  });
});
