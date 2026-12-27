import { expect, test } from "@playwright/test";
import { openSettings } from "../edit-settings/support";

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

test.describe("csp-header/settings-have-no-violations", () => {
  test("設定画面を開いてタブを切り替えても CSP 違反を出さない", async ({ page }) => {
    const violations = await collectCspViolations(page);
    await openSettings(page);
    await page.getByRole("tab", { name: "トークンの割り当て" }).click();
    await page.getByRole("tab", { name: "担当者の対応表" }).click();
    await expect(page.getByRole("heading", { name: "設定", exact: true })).toBeVisible();
    expect(violations).toEqual([]);
  });
});
