import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  ganttTitles,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showList,
  titles,
  writeCsv,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/hide-a-service", () => {
  test("サービスの印を外すと、ガント、一覧、バーンダウンからそのサービスのタスクが消え、ガントの案内の件数も減る。取りに行かない", async ({
    page,
    request,
  }) => {
    const project = unique("サービスを隠す");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/hide/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/hide", 1, "GitHub の課題", {
              milestone: { title: "M", due_on: `${daysFromToday(4)}T00:00:00Z` },
            }),
            {
              ...githubIssue("org/hide", 2, "GitHub の PR"),
              pull_request: { merged_at: null },
              draft: false,
            },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/hide/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    const csv = writeCsv([
      { key: "H-1", title: "Backlog の課題1", start: daysFromToday(-3), due: daysFromToday(5) },
      { key: "H-2", title: "Backlog の課題2", start: daysFromToday(-2), due: daysFromToday(8) },
    ]);
    await putProjects(request, [
      {
        name: project,
        sources: [
          "https://github.com/org/hide",
          { url: "https://example.backlog.com/projects/H", csv },
        ],
      },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    const before = api.count();

    expect((await ganttTitles(page)).sort()).toEqual(
      ["Backlog の課題1", "Backlog の課題2", "GitHub の課題"].sort(),
    );
    await expect(page.locator(".branch-unlinked-note")).toHaveText(
      "ほかの PR と MR は一覧に出ています(1件)",
    );

    const github = page
      .getByRole("group", { name: "見せるサービス" })
      .getByRole("button", { name: "GitHub", exact: true });
    await github.click();
    await expect(github).toHaveAttribute("aria-pressed", "false");
    expect(await ganttTitles(page)).toEqual(["Backlog の課題1", "Backlog の課題2"]);
    await expect(page.locator(".branch-unlinked-note")).toHaveCount(0);

    await showList(page);
    expect(await titles(page)).toEqual(["Backlog の課題1", "Backlog の課題2"]);

    const views = page.getByRole("group", { name: "見せ方" });
    await views.getByRole("button", { name: "バーンダウン" }).click();
    const chart = page.locator("svg.burndown-chart");
    await expect(chart).toHaveAttribute("aria-label", /総件数 2 件/);

    await github.click();
    await expect(chart).toHaveAttribute("aria-label", /総件数 3 件/);
    expect(api.count()).toBe(before);
  });
});
