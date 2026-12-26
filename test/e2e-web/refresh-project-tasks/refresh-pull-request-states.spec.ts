import { expect, test } from "@playwright/test";
import type { BoardState } from "../../../src/core/messages";
import type { FakeApi } from "../../fake-api/server";
import { githubReviewNode, githubReviewsReply } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  openBoard,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/refresh-pull-request-states", () => {
  test("開いているプルリクエストの承認、CI、競合を、更新のたびに読み直す", async ({
    page,
    request,
  }) => {
    const project = unique("PR の状態");
    let approved = false;
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/pr/issues?")) {
        return {
          status: 200,
          body: [
            {
              ...githubIssue("org/pr", 5, "開いている PR"),
              pull_request: { merged_at: null },
              draft: false,
            },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/pr/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") {
        return githubReviewsReply([
          githubReviewNode(
            5,
            approved
              ? { reviews: ["APPROVED"], rollup: "SUCCESS" }
              : { rollup: "FAILURE", mergeable: "CONFLICTING" },
          ),
        ]);
      }
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/pr"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    expect(await titles(page)).toEqual(["開いている PR"]);
    const read = async () =>
      (
        (await (
          await request.get(`/api/state?project=${encodeURIComponent(project)}`)
        ).json()) as BoardState
      ).tasks[0]?.review;
    expect(await read()).toEqual({ approval: "none", ci: "failure", conflict: true });

    approved = true;
    await refreshAndRedraw(page);
    expect(await read()).toEqual({ approval: "approved", ci: "success", conflict: false });
    expect(api.count((r) => r.url === "/graphql")).toBe(2);
  });
});
