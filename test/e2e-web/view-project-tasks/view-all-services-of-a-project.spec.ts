import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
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

test.describe("view-project-tasks/view-all-services-of-a-project", () => {
  test("全部のサービスの課題が混ざり、完了していないものが先、期限の近い順に並び、最後に取った時刻が分かる", async ({
    page,
    request,
  }) => {
    const project = unique("全サービス");
    const csv = writeCsv([
      { key: "DEMO-1", title: "B 期限が先", due: daysFromToday(10) },
      { key: "DEMO-2", title: "B 完了", status: "完了", due: daysFromToday(1) },
    ]);
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/front/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/front", 1, "G 期限が近い", {
              milestone: { due_on: `${daysFromToday(2)}T00:00:00Z` },
            }),
          ],
        };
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
    expect(await titles(page)).toEqual(["G 期限が近い", "B 期限が先", "B 完了"]);
    await expect(page.locator(".last-refreshed")).toContainText("最終更新:");

    // 開き直しても控えから見せ、管理ツールへは取りに行かない
    const before = api.count();
    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await titles(page)).toEqual(["G 期限が近い", "B 期限が先", "B 完了"]);
    expect(api.count()).toBe(before);
  });
});
