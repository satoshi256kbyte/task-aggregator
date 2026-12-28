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
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const milestone = (days: number) => ({ title: "M", due_on: `${daysFromToday(days)}T00:00:00Z` });
const pull = (number: number, title: string, over: Record<string, unknown> = {}) => ({
  ...githubIssue("org/br", number, title),
  pull_request: { merged_at: null },
  draft: false,
  ...over,
});

test.describe("switch-task-view/see-pull-requests-under-their-tasks", () => {
  test("課題の下に、つながった完了していない PR が枝で出る。期限が近い課題の枝が上で、2つの課題につながる PR は両方の下に出る", async ({
    page,
    request,
  }) => {
    const project = unique("枝");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/br/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/br", 2, "遠い課題", { milestone: milestone(10) }),
            githubIssue("org/br", 1, "近い課題", { milestone: milestone(3) }),
            pull(5, "両方の PR", { body: "#1 と #2" }),
            pull(3, "近い PR", { body: "closes #1" }),
            pull(4, "マージ済みの PR", {
              body: "closes #1",
              state: "closed",
              pull_request: { merged_at: "2026-12-10T00:00:00Z" },
            }),
            pull(6, "つながらない PR"),
            pull(7, "コメントの PR"),
          ],
        };
      }
      if (req.url.startsWith("/repos/org/br/issues/comments")) {
        return {
          status: 200,
          body: [
            {
              issue_url: "https://api.github.com/repos/org/br/issues/7",
              body: "#2 の続き",
              updated_at: "2026-12-10T06:00:00Z",
            },
          ],
        };
      }
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/br"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    expect(await ganttTitles(page)).toEqual([
      "近い課題",
      "└ 近い PR",
      "└ 両方の PR",
      "遠い課題",
      "└ 両方の PR",
      "└ コメントの PR",
    ]);
    // 枝の行は棒を持たない。コメントにしか書かれていないつながりは、そのことが分かる
    const branches = page.locator(".gantt-branch");
    await expect(branches.locator(".gantt-bar, .gantt-due-only")).toHaveCount(0);
    await expect(branches.filter({ hasText: "コメントの PR" })).toContainText("コメントで言及");
    await expect(branches.filter({ hasText: "近い PR" })).not.toContainText("コメントで言及");
    // マージ済みとつながらないものは、一覧にあることを数で伝える
    await expect(page.locator(".branch-unlinked-note")).toHaveText(
      "ほかの PR と MR は一覧に出ています(2件)",
    );

    await showList(page);
    const issueRow = page
      .locator("table.task-list tbody tr")
      .filter({ has: page.locator("td:nth-child(3) .task-title", { hasText: "近い課題" }) });
    await expect(issueRow.locator(".task-relationship-title")).toHaveText([
      "近い PR",
      "マージ済みの PR",
      "両方の PR",
    ]);
    const pullRow = page
      .locator("table.task-list tbody tr")
      .filter({ has: page.locator("td:nth-child(3) .task-title", { hasText: "コメントの PR" }) });
    await expect(pullRow.locator(".task-relationship-title")).toHaveText("遠い課題");
    await expect(pullRow.locator(".task-relationship-strength")).toHaveText("コメントで言及");
  });
});
