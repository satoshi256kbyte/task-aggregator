import { test, expect } from "@playwright/test";
import { openBoard, putProjects, refreshAndRedraw, writeCsv } from "../board-support";

test("saved-searches/open-saved-search", async ({ page, request }) => {
  const project = "保存条件を開く案件";
  const csv = writeCsv([
    { key: "OPEN-1", title: "山田の課題", assignee: "山田 太郎" },
    { key: "OPEN-2", title: "佐藤の課題", assignee: "佐藤 花子" },
  ]);
  await putProjects(request, [
    { name: project, sources: [{ url: "https://example.backlog.com/projects/OPEN", csv }] },
  ]);
  await openBoard(page, project);
  await refreshAndRedraw(page);
  await page.getByRole("combobox", { name: "担当者、マイルストーン、タグで絞る" }).fill("山田");
  await page.getByRole("combobox", { name: "担当者、マイルストーン、タグで絞る" }).press("Enter");
  await expect(page.locator(".keyword-text")).toContainText("担当者: 山田 太郎");
  await page.getByRole("button", { name: "この条件を保存", exact: true }).click();
  await page.getByLabel("保存する名前").fill("山田だけ");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  const nav = (await page.request.get("/api/state").then((response) => response.json())) as {
    projects: { savedSearches?: { name: string; keywords: unknown[] }[] }[];
  };
  expect(nav.projects[0]?.savedSearches?.[0]?.keywords).toEqual([
    { kind: "assignee", value: "山田 太郎" },
  ]);
  await page.getByRole("link", { name: "山田だけ", exact: true }).click();
  await expect(page).toHaveURL(/savedSearch=/);
  await expect(page.locator(".keyword-text")).toContainText("山田 太郎");
  await page.reload();
  await expect(page.locator(".keyword-text")).toContainText("山田 太郎");
});
