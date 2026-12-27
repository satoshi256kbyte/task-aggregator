// 札の E2E が使う、状態の違う PR を持つ偽の GitHub。
import type { FakeApi } from "../../fake-api/server";
import { githubReviewNode, githubReviewsReply } from "../../fake-api/server";
import { daysFromToday, fakeServices, githubIssue } from "../board-support";

export const REPO = "org/tags";

const pull = (number: number, title: string, over: Record<string, unknown> = {}) => ({
  ...githubIssue(REPO, number, title),
  pull_request: { merged_at: null },
  draft: false,
  ...over,
});

/**
 * 課題1つと、PR 5つ。下書き(未承認)、承認済み(CI ✓)、要修正(CI ✗、競合、課題1につながる)、
 * マージ済み、状態を読めなかったもの(状態の GraphQL の答えにない)
 */
export function startPullRequestFake(): Promise<FakeApi> {
  return fakeServices((req) => {
    if (req.url.startsWith(`/repos/${REPO}/issues?`)) {
      return {
        status: 200,
        body: [
          githubIssue(REPO, 1, "課題", {
            milestone: { title: "M", due_on: `${daysFromToday(3)}T00:00:00Z` },
          }),
          pull(2, "下書きの PR", { draft: true }),
          pull(3, "承認済みの PR"),
          pull(4, "困っている PR", { body: "closes #1" }),
          pull(5, "マージ済みの PR", {
            state: "closed",
            pull_request: { merged_at: "2026-12-10T00:00:00Z" },
          }),
          pull(6, "読めなかった PR"),
        ],
      };
    }
    if (req.url.startsWith(`/repos/${REPO}/issues/comments`)) return { status: 200, body: [] };
    if (req.url === "/graphql") {
      return githubReviewsReply([
        githubReviewNode(2),
        githubReviewNode(3, { reviews: ["APPROVED"], rollup: "SUCCESS" }),
        githubReviewNode(4, {
          reviews: ["CHANGES_REQUESTED"],
          rollup: "FAILURE",
          mergeable: "CONFLICTING",
        }),
      ]);
    }
    return undefined;
  });
}
