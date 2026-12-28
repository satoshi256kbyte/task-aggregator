import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
} from "../board-support";

test.describe("switch-task-view/see-progress-gauges", () => {
  test("ガントとバーンダウンに進捗横棒を出し、分類別チャートをダイアログで開く", async ({
    page,
    request,
  }) => {
    const project = unique("進捗横棒");
    const api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/progress/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/progress", 1, "v1の課題", {
              assignees: [{ login: "yamada" }, { login: "sato" }],
              milestone: { title: "v1", due_on: daysFromToday(5) },
              html_url: "https://github.com/org/progress/issues/1",
              created_at: "2026-12-01T00:00:00Z",
            }),
            githubIssue("org/progress", 2, "v2の課題", {
              assignees: [{ login: "sato" }],
              milestone: { title: "v2", due_on: daysFromToday(9) },
              html_url: "https://github.com/org/progress/issues/2",
              created_at: "2026-12-01T00:00:00Z",
            }),
          ],
        };
      }
      if (req.url.startsWith("/repos/org/progress/issues/comments"))
        return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    try {
      await putProjects(
        request,
        [{ name: project, sources: ["https://github.com/org/progress"] }],
        [
          { name: "山田", accounts: ["yamada"] },
          { name: "佐藤", accounts: ["sato"] },
        ],
      );
      await openBoard(page, project);
      await refreshAndRedraw(page);

      await expect(page.locator(".gantt .progress-gauge")).toHaveCount(1);
      await expect(page.locator(".gantt .progress-gauge")).toContainText("理想");
      await expect(page.locator(".gantt .progress-gauge-scale-end")).toHaveText("2件");
      await expect(page.locator(".gantt .progress-gauge-legend")).toHaveCount(1);
      await expect(page.locator(".gantt .progress-gauge-lane")).toHaveCount(3);
      await expect(page.locator(".gantt .lightning-line")).toHaveCount(0);
      await expect(page.locator(".gantt .lightning-late")).toHaveCount(0);
      await expect(page.getByRole("switch", { name: "イナズマ線" })).toHaveCount(0);

      await page
        .getByRole("group", { name: "見せ方" })
        .getByRole("button", { name: "バーンダウン" })
        .click();
      await expect(page.locator("svg.burndown-chart")).toHaveCount(1);
      await expect(page.locator(".progress-gauge")).toHaveCount(4);
      await expect(page.locator(".progress-gauge-legend")).toHaveCount(1);
      const scaleEnds = await page.locator(".progress-gauge-scale-end").allTextContents();
      expect(scaleEnds.every((text) => !text.includes("総件数"))).toBe(true);
      const trackWidths = await page
        .locator(".progress-gauge-track")
        .evaluateAll((elements) =>
          elements.map((element) => Math.round(element.getBoundingClientRect().width)),
        );
      expect([...new Set(trackWidths)]).toHaveLength(1);
      const gauges = page.locator(".progress-gauge");
      await expect(gauges.nth(0)).toContainText("v1");
      await expect(gauges.nth(1)).toContainText("v2");
      await expect(gauges.nth(2)).toContainText("佐藤");
      await expect(gauges.nth(3)).toContainText("山田");

      await gauges.nth(0).click();
      await expect(page.getByRole("dialog")).toContainText("v1 のバーンダウンチャート");
      await expect(page.getByRole("dialog")).toContainText("理想");
      await page.getByRole("dialog").getByRole("button", { name: "閉じる", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(gauges.nth(0)).toBeFocused();
    } finally {
      await api.close();
    }
  });
});
