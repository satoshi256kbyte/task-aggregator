import type { Page } from "@playwright/test";
import { waitUntilRefreshed } from "../board-support";

/** ナビゲーションの「全部の案件を取り直す」を確認し、裏の処理が終わるのを待って描き直す */
export async function refetchAndRedraw(page: Page): Promise<void> {
  await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "取り直す", exact: true }).click();
  await page.locator(".refreshing").waitFor();
  await waitUntilRefreshed(page);
}
