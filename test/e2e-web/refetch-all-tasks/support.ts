import type { Page } from "@playwright/test";
import { waitUntilRefreshed } from "../board-support";

/** 全部の案件を取り直すを押し、裏の処理が終わるのを待って描き直す */
export async function refetchAndRedraw(page: Page): Promise<void> {
  await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
  await page.locator(".refreshing").waitFor();
  await waitUntilRefreshed(page);
}
