import { test, expect } from "@playwright/test";
import { openBoard, putProjects, refreshAndRedraw, writeCsv } from "../board-support";

test("saved-searches/save-current-keywords", async ({ page, request }) => {
  const project = "保存条件案件";
  const csv = writeCsv([
    { key: "SAVE-1", title: "担当分の課題", assignee: "山田 太郎" },
    { key: "SAVE-2", title: "別の課題", assignee: "佐藤 花子" },
  ]);
  await putProjects(request, [
    { name: project, sources: [{ url: "https://example.backlog.com/projects/SAVE", csv }] },
  ]);
  await openBoard(page, project);
  await refreshAndRedraw(page);
  await page.getByRole("button", { name: "この条件を保存", exact: true }).click();
  await page.getByLabel("保存する名前").fill("担当分");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("link", { name: "担当分", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "担当分", exact: true })).toBeVisible();
});
