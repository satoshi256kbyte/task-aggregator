import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";
import { refetchAndRedraw } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refetch-all-tasks/refetch-every-task", () => {
  test("前回の内容を使わずに全部の案件を取り直し、元のサービスで消えた課題が外れる。確かめは出ない", async ({
    page,
    request,
  }) => {
    const project = unique("取り直し");
    const other = unique("別の案件");
    let gone = false;
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/all/issues?")) {
        return {
          status: 200,
          body: gone
            ? [githubIssue("org/all", 2, "残る課題")]
            : [githubIssue("org/all", 1, "消える課題"), githubIssue("org/all", 2, "残る課題")],
        };
      }
      if (req.url.startsWith("/repos/org/other/issues?")) {
        return { status: 200, body: [githubIssue("org/other", 1, "別の案件の課題")] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/all"] },
      { name: other, sources: ["https://github.com/org/other"] },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(["残る課題", "消える課題"].sort());

    gone = true;
    page.on("dialog", () => {
      throw new Error("確かめの画面が出た");
    });
    await refetchAndRedraw(page);
    expect(await titles(page)).toEqual(["残る課題"]);
    const refetched = api.requests.filter((r) => r.url.startsWith("/repos/org/all/issues?")).at(-1);
    expect(refetched?.url).not.toContain("since=");
    // 見せていない案件も取り直す
    expect(api.count((r) => r.url.startsWith("/repos/org/other/issues?"))).toBe(1);
  });
});
