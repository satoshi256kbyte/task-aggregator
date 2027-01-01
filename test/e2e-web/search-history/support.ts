// 検索の履歴の E2E が使う手順。履歴はブラウザーの localStorage にあるので、コンテキストごとに別になる。
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { searchBox } from "../filter-tasks/search-support";

export const HISTORY_KEY = "task-aggregator.search-history";

export type SeedEntry = {
  match: "by-kind" | "all" | "any";
  keywords: { kind: "assignee" | "milestone" | "tag"; value: string }[];
};

/** ページを開く前に、履歴を入れる。開き直しで上書きしないよう、すでにあれば入れない */
export async function seedHistory(page: Page, entries: SeedEntry[]): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    },
    { key: HISTORY_KEY, value: JSON.stringify({ version: 1, entries }) },
  );
}

export function storedHistory(page: Page): Promise<string | null> {
  return page.evaluate((key) => window.localStorage.getItem(key), HISTORY_KEY);
}

/** 検索ボックスと札の場所の外を押して、履歴に残す */
export async function leaveSearch(page: Page): Promise<void> {
  await page.getByRole("heading", { level: 2 }).click();
}

/** 空の入力欄にフォーカスして、履歴を出す */
export async function openHistory(page: Page): Promise<void> {
  await searchBox(page).click();
  await expect(page.getByRole("group", { name: "履歴" })).toBeVisible();
}

export function historyOption(page: Page, name: string) {
  return page.getByRole("listbox", { name: "候補" }).getByRole("option", { name, exact: true });
}
