import { test, expect } from "@playwright/test";
import { openBoard, putProjects, refreshAndRedraw, writeCsv } from "../board-support";

test("saved-searches/delete-and-undo-saved-search", async ({ page, request }) => {
  const project = "保存条件を消す案件";
  const csv = writeCsv([{ key: "DELETE-1", title: "削除対象の課題", assignee: "山田 太郎" }]);
  await putProjects(request, [
    { name: project, sources: [{ url: "https://example.backlog.com/projects/DELETE", csv }] },
  ]);
  await openBoard(page, project);
  await refreshAndRedraw(page);
  await page.getByRole("button", { name: "この条件を保存", exact: true }).click();
  await page.getByLabel("保存する名前").fill("あとで戻す");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("button", { name: "保存した検索「あとで戻す」を消す" }).click();
  await expect(page.locator(".saved-search-undo")).toContainText("あとで戻す");
  await page.getByRole("button", { name: "元に戻す", exact: true }).click();
  await expect(page.getByRole("link", { name: "あとで戻す", exact: true })).toBeVisible();
});
