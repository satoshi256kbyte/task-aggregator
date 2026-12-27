import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, writeCsv } from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/refresh-from-a-backlog-csv", () => {
  test("CSV を書いた取得元は、通信せずにファイルを読み、課題が並ぶ", async ({ page, request }) => {
    const project = unique("CSV");
    api = await fakeServices(() => undefined);
    const csv = writeCsv([
      { key: "CSV-1", title: "CSV の課題1", assignee: "テスト太郎" },
      { key: "CSV-2", title: "CSV の課題2", status: "完了" },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/CSV", csv }] },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const rows = page.locator("table.task-list tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("CSV の課題1");
    await expect(rows.nth(0)).toContainText("テスト太郎");
    await expect(rows.nth(0).locator(".icon-kind")).toHaveAttribute("aria-label", "Backlog の課題");
    await expect(rows.nth(1)).toContainText("CSV の課題2");
    expect(api.count()).toBe(0);
    // CSV のパスは、画面にも state にも出ない
    expect(await page.content()).not.toContain(csv);
  });
});
