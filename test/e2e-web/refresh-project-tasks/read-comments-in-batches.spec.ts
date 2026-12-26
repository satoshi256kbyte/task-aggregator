import { expect, test } from "@playwright/test";
import type { BoardState } from "../../../src/core/messages";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/read-comments-in-batches", () => {
  test("課題を取ったあと、コメントをまとめて読み、課題とプルリクエストのつながりが付く。コメントの文は画面に出ない", async ({
    page,
    request,
  }) => {
    const project = unique("コメント");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/cm/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/cm", 1, "課題"),
            { ...githubIssue("org/cm", 2, "PR"), pull_request: { merged_at: null }, draft: false },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/cm/issues/comments")) {
        return {
          status: 200,
          body: [
            {
              issue_url: "https://api.github.com/repos/org/cm/issues/2",
              body: "秘密のコメント本文 closes #1",
              updated_at: "2026-12-10T06:00:00Z",
            },
          ],
        };
      }
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/cm"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    expect(api.count((r) => r.url.startsWith("/repos/org/cm/issues/comments"))).toBe(1);
    const res = await request.get(`/api/state?project=${encodeURIComponent(project)}`);
    const state = (await res.json()) as BoardState;
    expect(state.links).toEqual([
      {
        issueId: "github:github.com/org/cm#1",
        branchId: "github:github.com/org/cm#2",
        strength: "comment",
      },
    ]);
    expect(JSON.stringify(state)).not.toContain("秘密のコメント本文");
    await expect(page.getByText("秘密のコメント本文")).toHaveCount(0);
  });
});
