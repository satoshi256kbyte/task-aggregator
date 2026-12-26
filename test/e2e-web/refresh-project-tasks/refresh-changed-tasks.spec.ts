import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { E2E_GITHUB_TOKEN } from "../env";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/refresh-changed-tasks", () => {
  test("2回目からは前回の時刻以降を頼み、変わった課題だけが入れ替わり、変わらない課題は残る", async ({
    page,
    request,
  }) => {
    const project = unique("差分");
    let round = 0;
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/diff/issues?")) {
        round += 1;
        return round === 1
          ? {
              status: 200,
              body: [
                githubIssue("org/diff", 1, "古い題名"),
                githubIssue("org/diff", 2, "変わらない"),
              ],
            }
          : {
              status: 200,
              body: [
                githubIssue("org/diff", 1, "新しい題名"),
                githubIssue("org/diff", 3, "追加された課題"),
              ],
            };
      }
      if (req.url.startsWith("/repos/org/diff/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/diff"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(["古い題名", "変わらない"].sort());
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(
      ["変わらない", "新しい題名", "追加された課題"].sort(),
    );

    const calls = api.requests.filter((r) => r.url.startsWith("/repos/org/diff/issues?"));
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).not.toContain("since=");
    expect(calls[1]?.url).toContain("since=");
    expect(calls[1]?.headers["authorization"]).toBe(`Bearer ${E2E_GITHUB_TOKEN}`);
    // 読み取りだけ。状態の GraphQL は、問い合わせを POST で送る
    expect(api.requests.every((r) => r.method === "GET" || r.url === "/graphql")).toBe(true);
  });
});
