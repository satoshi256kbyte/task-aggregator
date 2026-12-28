import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { FAKE_PORTS } from "../env";
import {
  daysFromToday,
  fakeServices,
  ganttTitles,
  gitlabCommentsReply,
  gitlabMergeRequest,
  gitlabReviewNode,
  gitlabReviewsReply,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showList,
  writeCsv,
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
    await expect(page.locator("table.task-list tbody tr.task-list-child .task-title")).toHaveText([
      "近い PR",
      "マージ済みの PR",
      "両方の PR",
      "両方の PR",
      "コメントの PR",
    ]);
    await expect(
      page.locator("table.task-list tbody tr.task-list-child").filter({ hasText: "コメントの PR" }),
    ).toContainText("コメントで言及");
  });

  test("Backlog課題とGitHub PR、GitLab MRの本文・コメントのつながりを一覧とガントで示す", async ({
    page,
    request,
  }) => {
    const project = unique("横断関係");
    const csv = writeCsv([{ key: "XL-1", title: "Backlogの課題", due: daysFromToday(3) }]);
    const gitlabPath = "org/cross";
    api = await fakeServices((req) => {
      if (req.port === FAKE_PORTS.github && req.url.startsWith("/repos/org/cross/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/cross", 1, "GitHub PR", {
              body: "XL-1 を直す",
              pull_request: { merged_at: null },
              draft: false,
            }),
          ],
        };
      }
      if (req.port === FAKE_PORTS.github && req.url.includes("/issues/comments")) {
        return { status: 200, body: [] };
      }
      if (req.port === FAKE_PORTS.github && req.url === "/graphql") return NO_PULLS;
      if (
        req.port === FAKE_PORTS.gitlab &&
        req.url.startsWith("/api/v4/projects/org%2Fcross/issues?")
      ) {
        return { status: 200, body: [] };
      }
      if (
        req.port === FAKE_PORTS.gitlab &&
        req.url.startsWith("/api/v4/projects/org%2Fcross/merge_requests?")
      ) {
        return {
          status: 200,
          body: [
            gitlabMergeRequest(gitlabPath, 1, "GitLab MR", "XL-1 を対応"),
            gitlabMergeRequest(gitlabPath, 2, "コメントだけのGitLab MR"),
          ],
        };
      }
      if (req.port === FAKE_PORTS.gitlab && req.url === "/api/graphql") {
        if (req.body.includes("notes(first")) {
          return gitlabCommentsReply([], [{ iid: 2, notes: ["XL-1 を確認"] }]);
        }
        if (req.body.includes("mergeRequests(state: opened")) {
          return gitlabReviewsReply([gitlabReviewNode(1), gitlabReviewNode(2)]);
        }
      }
      return undefined;
    });
    await putProjects(request, [
      {
        name: project,
        sources: [
          "https://github.com/org/cross",
          "https://gitlab.com/org/cross",
          { url: "https://example.backlog.com/projects/XL", csv },
        ],
      },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    expect(await ganttTitles(page)).toEqual([
      "Backlogの課題",
      "└ GitHub PR",
      "└ GitLab MR",
      "└ コメントだけのGitLab MR",
    ]);

    await showList(page);
    const row = (title: string) =>
      page.locator("table.task-list tbody tr").filter({
        has: page.locator("td:nth-child(3) .task-title").filter({
          hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}$`),
        }),
      });
    const childRows = page.locator("table.task-list tbody tr.task-list-child");
    await expect(childRows.locator(".task-title")).toHaveText([
      "GitHub PR",
      "GitLab MR",
      "コメントだけのGitLab MR",
    ]);
    await expect(row("Backlogの課題")).not.toHaveClass(/task-list-child/);
    await expect(row("GitHub PR")).toHaveClass(/task-list-child/);
    await expect(row("GitHub PR").locator(".task-title")).toHaveText("GitHub PR");
    await expect(row("GitLab MR").locator(".task-title")).toHaveText("GitLab MR");
    await expect(row("コメントだけのGitLab MR").locator(".task-title")).toHaveText(
      "コメントだけのGitLab MR",
    );
    await expect(row("コメントだけのGitLab MR").locator(".task-relationship-strength")).toHaveText(
      "コメントで言及",
    );
  });
});
