import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  ganttTitles,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
  showGantt,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/list-pull-requests-only", () => {
  test("一覧には課題と PR が種類と状態とともに混ざって並び、ガントには課題の棒だけが出て、つながらない PR は一覧にあることを数で伝える", async ({
    page,
    request,
  }) => {
    const project = unique("PR は一覧");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/lp/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/lp", 1, "課題", {
              milestone: { title: "M", due_on: `${daysFromToday(3)}T00:00:00Z` },
            }),
            {
              ...githubIssue("org/lp", 2, "開いている PR"),
              pull_request: { merged_at: null },
              draft: false,
            },
            {
              ...githubIssue("org/lp", 3, "マージ済みの PR"),
              state: "closed",
              pull_request: { merged_at: "2026-12-10T00:00:00Z" },
              draft: false,
            },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/lp/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/lp"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    // 種類、タスク、状態の列
    const cells = await page.locator("table.task-list tbody tr").evaluateAll((rows) =>
      rows.map((row) => {
        const cells = row.querySelectorAll("td");
        return [
          cells[1]?.querySelector(".icon-kind")?.getAttribute("aria-label") ?? "",
          cells[2]?.querySelector(".task-title")?.textContent ?? "",
          cells[4]?.textContent ?? "",
        ];
      }),
    );
    expect(cells.sort()).toEqual(
      [
        ["GitHub の課題", "課題", "open"],
        ["GitHub のプルリクエスト", "開いている PR", "open"],
        ["GitHub のプルリクエスト", "マージ済みの PR", "マージ済み"],
      ].sort(),
    );

    await showGantt(page);
    expect(await ganttTitles(page)).toEqual(["課題"]);
    await expect(page.locator(".gantt-row .gantt-due-only")).toHaveCount(1);
    await expect(page.locator(".branch-unlinked-note")).toHaveText(
      "ほかの PR と MR は一覧に出ています(2件)",
    );
  });
});
