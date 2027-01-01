import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { githubIssue, NO_PULLS } from "../board-support";
import type { FakeHandler } from "../../fake-api/server";

/** 今日から days 日前の日付(YYYY-MM-DD、UTC)。サーバーの「今日」も UTC */
export function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** 完了した GitHub の課題。完了日と最後に更新された日を渡す。完了日が null なら、取れない課題になる */
export function closedIssue(
  repo: string,
  number: number,
  title: string,
  closedAt: string | null,
  updatedAt: string = closedAt ?? daysAgo(0),
): Record<string, unknown> {
  return githubIssue(repo, number, title, {
    state: "closed",
    closed_at: closedAt === null ? null : `${closedAt}T00:00:00Z`,
    updated_at: `${updatedAt}T00:00:00Z`,
  });
}

/** 開いている GitHub の課題。最後に更新された日を渡す */
export function openIssue(
  repo: string,
  number: number,
  title: string,
  updatedAt: string,
): Record<string, unknown> {
  return githubIssue(repo, number, title, { updated_at: `${updatedAt}T00:00:00Z` });
}

/** 1つのリポジトリの課題を返し、そのほか(コメントと PR の状態)は空にする偽のサーバーの返事 */
export function issuesOf(repo: string, issues: () => unknown[]): FakeHandler {
  return (req) => {
    if (req.url.startsWith(`/repos/${repo}/issues?`)) return { status: 200, body: issues() };
    if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  };
}

export const staleButton = (page: Page) =>
  page.getByRole("button", { name: "古い課題を削除", exact: true });

/** 「古い課題を削除」を選び、件数が出るまで待つ */
export async function openStaleDialog(page: Page) {
  await staleButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/合計: \d+件|対象の課題は0件です/)).toBeVisible();
  return dialog;
}

/** ダイアログの日数の入力 */
export const daysInput = (page: Page) =>
  page.getByRole("dialog").getByLabel("日数", { exact: false });
