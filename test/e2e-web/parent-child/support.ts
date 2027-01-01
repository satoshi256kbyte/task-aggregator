// 親子関係の E2E の共通の手順。外部サービスは偽の GitHub だけを使い、親は課題の応答の parent_issue_url で渡す。
import type { Page } from "@playwright/test";
import type { FakeHandler } from "../../fake-api/server";
import { githubIssue, NO_PULLS } from "../board-support";

/** GitHub の課題の応答の parent_issue_url。親なしは null */
export function parentUrl(repo: string, number: number): string {
  return `https://api.github.com/repos/${repo}/issues/${String(number)}`;
}

/** 期限のあるマイルストーンを持つ課題。due は YYYY-MM-DD。parent は同じリポジトリの課題の番号 */
export function issue(
  repo: string,
  number: number,
  title: string,
  options: { due?: string; parent?: number | string | null; updatedAt?: string } = {},
): Record<string, unknown> {
  const { due, parent = null, updatedAt = "2026-12-10T05:00:00Z" } = options;
  return githubIssue(repo, number, title, {
    updated_at: updatedAt,
    parent_issue_url:
      parent === null ? null : typeof parent === "string" ? parent : parentUrl(repo, parent),
    ...(due === undefined ? {} : { milestone: { title: "M", due_on: `${due}T00:00:00Z` } }),
  });
}

/** 本文で課題につながる PR。body は「closes #n」の形 */
export function pull(
  repo: string,
  number: number,
  title: string,
  body: string,
): Record<string, unknown> {
  return githubIssue(repo, number, title, {
    body,
    pull_request: { merged_at: null },
    draft: false,
  });
}

/** 1つのリポジトリの課題の一覧を返す偽の GitHub。issues が number を返したら、その HTTP の状態で失敗させる */
export function githubRepo(repo: string, issues: () => unknown[] | number): FakeHandler {
  return (req) => {
    if (req.url.startsWith(`/repos/${repo}/issues?`)) {
      const value = issues();
      return typeof value === "number" ? { status: value, body: {} } : { status: 200, body: value };
    }
    if (req.url.startsWith(`/repos/${repo}/issues/comments`)) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  };
}

/** 一覧の行の「深さ:題名」。aria-level と題名を、並びのまま読む */
export async function listRows(page: Page): Promise<string[]> {
  return page.locator("table.task-list tbody tr").evaluateAll((trs) =>
    trs.map((tr) => {
      const title = tr.querySelector("td:nth-child(3) .task-title")?.textContent ?? "";
      return `${tr.getAttribute("aria-level") ?? ""}:${title}`;
    }),
  );
}

/** ガントの行の「深さ:題名」。枝の行は PR/MR の題名。深さはクラス gantt-depth-n。最上位は 1 */
export async function ganttRows(page: Page): Promise<string[]> {
  return page.locator(".gantt-row, .gantt-branch").evaluateAll((rows) =>
    rows.map((row) => {
      const depth = /gantt-depth-(\d)/.exec(row.getAttribute("class") ?? "")?.[1] ?? "1";
      return `${depth}:${row.querySelector(".gantt-name")?.textContent ?? ""}`;
    }),
  );
}
