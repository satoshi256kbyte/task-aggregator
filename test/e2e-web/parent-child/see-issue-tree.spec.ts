import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showList,
  writeCsv,
} from "../board-support";
import { ganttRows, githubRepo, issue, listRows, parentUrl, pull } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const REPO = "org/tree";

test.describe("parent-child/see-issue-tree", () => {
  test("親課題の下に子課題、その下に子課題のPRを、一覧とガントの同じ並びで出す。親が取れない、循環、孫にあたる課題も最上位か子として残る。追加の通信はない", async ({
    page,
    request,
  }) => {
    const project = unique("親子の木");
    api = await fakeServices(
      githubRepo(REPO, () => [
        issue(REPO, 1, "GitHub親", { due: daysFromToday(3) }),
        issue(REPO, 2, "GitHub子", { due: daysFromToday(4), parent: 1 }),
        issue(REPO, 3, "孫課題", { due: daysFromToday(5), parent: 2 }),
        issue(REPO, 4, "親不在の子", { parent: 99 }),
        issue(REPO, 5, "循環A", { parent: 6 }),
        issue(REPO, 6, "循環B", { parent: 5 }),
        pull(REPO, 7, "子のPR", "closes #2"),
        issue(REPO, 8, "別リポジトリの親", { parent: parentUrl("other/repo", 1) }),
      ]),
    );
    const csv = writeCsv([
      { key: "XL-1", title: "Backlog親", due: daysFromToday(1) },
      { key: "XL-2", title: "Backlog子", due: daysFromToday(2), parent: "XL-1" },
    ]);
    await putProjects(request, [
      {
        name: project,
        sources: [
          `https://github.com/${REPO}`,
          { url: "https://example.backlog.com/projects/XL", csv },
        ],
      },
    ]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    // 循環は、IDの辞書順で後ろの課題(循環B)の親を外して切る。孫課題は最上位に置く。課題は1件も隠れない
    await expect
      .poll(() => ganttRows(page))
      .toEqual([
        "1:Backlog親",
        "2:Backlog子",
        "1:GitHub親",
        "2:GitHub子",
        "3:子のPR",
        "1:孫課題",
        "1:親不在の子",
        "1:循環B",
        "2:循環A",
        "1:別リポジトリの親",
      ]);

    await showList(page);
    expect(await listRows(page)).toEqual([
      "1:Backlog親",
      "2:Backlog子",
      "1:GitHub親",
      "2:GitHub子",
      "3:子のPR",
      "1:孫課題",
      "1:親不在の子",
      "1:循環B",
      "2:循環A",
      "1:別リポジトリの親",
    ]);

    // 取りに行ったのは課題の一覧の1回だけで、親や子のための呼び出しはない。画面の操作と開き直しでも増えない
    const issuesCalls = () => api.count((r) => r.url.startsWith(`/repos/${REPO}/issues?`));
    const calls = api.requests.length;
    expect(issuesCalls()).toBe(1);
    expect(api.count((r) => /\/parent|sub_issues/.test(r.url))).toBe(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: project })).toBeVisible();
    await showList(page);
    expect(await listRows(page)).toHaveLength(10);
    expect(api.requests.length).toBe(calls);
  });
});
