import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
} from "../board-support";
import { ganttRows, githubRepo, issue, listRows, pull } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const REPO = "org/hide";

test.describe("parent-child/hide-children", () => {
  test("「子課題を隠す」で、子課題とその下のPRだけを隠す。親の直接のPRと、親が見えない子課題は残り、集計は変わらず、通信もしない。開き直すと表示に戻る", async ({
    page,
    request,
  }) => {
    const project = unique("子課題を隠す");
    api = await fakeServices(
      githubRepo(REPO, () => [
        issue(REPO, 1, "親課題", { due: daysFromToday(3) }),
        issue(REPO, 2, "子課題", { due: daysFromToday(4), parent: 1 }),
        issue(REPO, 3, "親不在の子課題", { due: daysFromToday(5), parent: 99 }),
        pull(REPO, 10, "親のPR", "closes #1"),
        pull(REPO, 11, "子のPR", "closes #2"),
      ]),
    );
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    const hide = page.getByRole("switch", { name: "子課題を隠す" });
    const gauge = page.locator(".gantt .progress-gauge");

    await expect(hide).not.toBeChecked();
    expect(await ganttRows(page)).toEqual([
      "1:親課題",
      "2:親のPR",
      "2:子課題",
      "3:子のPR",
      "1:親不在の子課題",
    ]);
    const gaugeText = await gauge.textContent();
    await expect(page.locator(".gantt .progress-gauge-scale-end")).toHaveText("3件");
    const calls = api.requests.length;

    await hide.check();
    expect(await ganttRows(page)).toEqual(["1:親課題", "2:親のPR", "1:親不在の子課題"]);
    expect(await gauge.textContent()).toBe(gaugeText);
    await expect(page.locator(".gantt .progress-gauge-scale-end")).toHaveText("3件");

    await showList(page);
    expect(await listRows(page)).toEqual(["1:親課題", "2:親のPR", "1:親不在の子課題"]);

    await hide.uncheck();
    expect(await listRows(page)).toEqual([
      "1:親課題",
      "2:親のPR",
      "2:子課題",
      "3:子のPR",
      "1:親不在の子課題",
    ]);
    await hide.check();
    await showGantt(page);
    expect(await ganttRows(page)).toEqual(["1:親課題", "2:親のPR", "1:親不在の子課題"]);

    // 隠す操作と画面の切り替えでは、管理ツールへ取りに行かない
    expect(api.requests.length).toBe(calls);

    // ページを開き直すと、子課題を表示する状態に戻る
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: project })).toBeVisible();
    await expect(page.getByRole("switch", { name: "子課題を隠す" })).not.toBeChecked();
    expect(await ganttRows(page)).toHaveLength(5);
    expect(api.requests.length).toBe(calls);
  });
});
