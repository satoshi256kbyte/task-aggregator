import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  openList,
  putProjects,
  refreshAndRedraw,
  waitUntilRefreshed,
} from "../board-support";
import { githubRepo, issue, listRows } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const REPO = "org/rel";

test.describe("parent-child/refresh-relations", () => {
  test("更新を押したときだけ親子関係を取り直す。外れた親も反映し、失敗した取得元は前回の親子関係を残す。親のための追加の呼び出しはない", async ({
    page,
    request,
  }) => {
    const project = unique("親子の更新");
    let round = 1;
    const base = (updatedAt: string, parent: number | null) => [
      issue(REPO, 1, "親課題", { due: daysFromToday(3) }),
      issue(REPO, 2, "子課題", { due: daysFromToday(4), parent, updatedAt }),
    ];
    api = await fakeServices(
      githubRepo(REPO, () => {
        if (round === 1) return base("2026-12-10T05:00:00Z", null);
        if (round === 2) return [base("2026-12-11T05:00:00Z", 1)[1]];
        if (round === 3) return [base("2026-12-12T05:00:00Z", null)[1]];
        return 500;
      }),
    );
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    expect(await listRows(page)).toEqual(["1:親課題", "1:子課題"]);

    // 開いただけ、見せ方を切り替えただけでは取りに行かない
    const calls = api.requests.length;
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: project })).toBeVisible();
    expect(api.requests.length).toBe(calls);

    // 親を付けた課題だけが返っても、変わらない親課題は残り、子課題が親の下に入る
    round = 2;
    await openList(page, project);
    await refreshAndRedraw(page);
    expect(await listRows(page)).toEqual(["1:親課題", "2:子課題"]);

    // 親を外した課題は、親なしに戻る
    round = 3;
    await refreshAndRedraw(page);
    expect(await listRows(page)).toEqual(["1:親課題", "1:子課題"]);

    // 取得に失敗した取得元は、前回の課題を残す
    round = 2;
    await refreshAndRedraw(page);
    expect(await listRows(page)).toEqual(["1:親課題", "2:子課題"]);
    round = 4;
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await expect(page.locator(".refreshing")).toHaveCount(0, { timeout: 20_000 });
    await waitUntilRefreshed(page);
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText(REPO);
    expect(await listRows(page)).toEqual(["1:親課題", "2:子課題"]);

    // 取った呼び出しは、課題の一覧だけ。親や子を取る呼び出しはない
    expect(api.count((r) => /\/parent|sub_issues/.test(r.url))).toBe(0);
    expect(api.count((r) => r.url.startsWith(`/repos/${REPO}/issues?`))).toBe(5);
  });
});
