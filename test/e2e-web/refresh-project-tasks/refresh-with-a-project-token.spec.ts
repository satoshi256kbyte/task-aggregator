import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { E2E_GITHUB_TOKEN, E2E_GITHUB_TOKEN_K } from "../env";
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

test.describe("refresh-project-tasks/refresh-with-a-project-token", () => {
  test("キーのある案件は `_<キー>` 付きの環境変数のトークンで取り、キーのない案件の控えと混ざらない", async ({
    page,
    request,
  }) => {
    const keyed = unique("キーあり");
    const plain = unique("キーなし");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/shared/issues?")) {
        const keyedCall = req.headers["authorization"] === `Bearer ${E2E_GITHUB_TOKEN_K}`;
        return {
          status: 200,
          body: [githubIssue("org/shared", 1, keyedCall ? "K で見える課題" : "共通で見える課題")],
        };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: keyed, key: "K", sources: ["https://github.com/org/shared"] },
      { name: plain, sources: ["https://github.com/org/shared"] },
    ]);
    await openBoard(page, keyed);
    await refreshAndRedraw(page);
    expect(await titles(page)).toEqual(["K で見える課題"]);
    await openBoard(page, plain);
    await refreshAndRedraw(page);
    expect(await titles(page)).toEqual(["共通で見える課題"]);

    const auth = api.requests
      .filter((r) => r.url.startsWith("/repos/org/shared/issues?"))
      .map((r) => r.headers["authorization"]);
    expect(auth).toEqual([`Bearer ${E2E_GITHUB_TOKEN_K}`, `Bearer ${E2E_GITHUB_TOKEN}`]);
    await openBoard(page, keyed);
    expect(await titles(page)).toEqual(["K で見える課題"]);
  });
});
