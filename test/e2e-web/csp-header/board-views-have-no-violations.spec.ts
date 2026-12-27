import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showList,
  writeCsv,
} from "../board-support";

async function collectCspViolations(page: import("@playwright/test").Page): Promise<string[]> {
  const violations: string[] = [];
  await page.addInitScript(() => {
    window.addEventListener("securitypolicyviolation", (event) => {
      console.error(`CSP violation: ${event.violatedDirective}`);
    });
  });
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /content security policy|csp violation|violat/i.test(message.text())
    ) {
      violations.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    if (/content security policy|violat/i.test(error.message)) violations.push(error.message);
  });
  return violations;
}

test.describe("csp-header/board-views-have-no-violations", () => {
  test("課題のガント、一覧、バーンダウンを開いても CSP 違反を出さない", async ({
    page,
    request,
  }) => {
    const project = unique("CSP");
    const csv = writeCsv([
      {
        key: "CSP-1",
        title: "CSP の課題",
        start: daysFromToday(-2),
        due: daysFromToday(3),
      },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/CSP", csv }] },
    ]);

    const violations = await collectCspViolations(page);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    await expect(page.locator(".gantt")).toBeVisible();
    // 棒の位置と幅は Preact が CSSOM で入れる。CSP の下でも効いていて、幅が 0 にならない
    const bar = await page.locator(".gantt-bar").first().boundingBox();
    expect(bar?.width ?? 0).toBeGreaterThan(0);

    await showList(page);
    await expect(page.locator("table.task-list")).toBeVisible();

    await page
      .getByRole("group", { name: "見せ方" })
      .getByRole("button", { name: "バーンダウン" })
      .click();
    await expect(page.locator(".burndown")).toBeVisible();

    expect(violations).toEqual([]);
  });

  test("文字の style 属性は、CSP に止められて違反として見つかる", async ({ page }) => {
    const violations = await collectCspViolations(page);
    await page.goto("/");
    await page.evaluate(() => {
      document.body.setAttribute("style", "outline: 1px solid red");
    });
    await expect.poll(() => violations.length).toBeGreaterThan(0);
  });
});
