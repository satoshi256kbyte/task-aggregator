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
  writeCsv,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("view-project-tasks/view-one-service-of-a-project", () => {
  test("サービスを選ぶとそのサービスの課題だけが出て、サービスの印であとから足せる", async ({
    page,
    request,
  }) => {
    const project = unique("1サービス");
    const csv = writeCsv([{ key: "DEMO-1", title: "B 課題" }]);
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/front/issues?")) {
        return { status: 200, body: [githubIssue("org/front", 1, "G 課題")] };
      }
      if (req.url.startsWith("/repos/org/front/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      {
        name: project,
        sources: [
          "https://github.com/org/front",
          { url: "https://example.backlog.com/projects/DEMO", csv },
        ],
      },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const before = api.count();
    await page
      .getByRole("navigation", { name: "案件の一覧" })
      .locator("li", { hasText: project })
      .getByRole("link", { name: "GitHub", exact: true })
      .click();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await titles(page)).toEqual(["G 課題"]);
    await page.getByRole("button", { name: "Backlog", exact: true }).click();
    expect((await titles(page)).sort()).toEqual(["B 課題", "G 課題"]);
    expect(api.count()).toBe(before);
  });
});
