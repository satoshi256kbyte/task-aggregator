// 課題の画面の E2E の共通の手順。設定は API で入れ、控えは画面の「更新」で作る(tasks.md の T017)。
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { ApiMember, ApiMilestoneGroup, ApiProject } from "../../src/core/messages";
import {
  gitlabReviewNode as fakeGitlabReviewNode,
  gitlabReviewsReply as fakeGitlabReviewsReply,
  startFakeApi,
} from "../fake-api/server";
import type { FakeApi, FakeHandler } from "../fake-api/server";
import { FAKE_PORTS } from "./env";

/** 設定を、いまの revision で丸ごと入れ直す。ほかの E2E の案件は消える(1つの DB を共有するため) */
export async function putProjects(
  request: APIRequestContext,
  projects: ApiProject[],
  members: ApiMember[] = [],
  milestoneGroups: ApiMilestoneGroup[] = [],
): Promise<void> {
  const current = (await (await request.get("/api/settings")).json()) as { revision: number };
  const res = await request.put("/api/settings", {
    data: { revision: current.revision, projects, credentials: [], members, milestoneGroups },
  });
  expect(res.status()).toBe(200);
}

/** 偽の GitHub と GitLab を立てる。返事はテストごとに決める */
export function fakeServices(handler: FakeHandler): Promise<FakeApi> {
  return startFakeApi([FAKE_PORTS.github, FAKE_PORTS.gitlab], handler);
}

/** 今日から days 日ずらした日(YYYY-MM-DD)。画面の日付の範囲は、今日の14日前から28日後まで */
export function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const CSV_HEAD = "キー,件名,詳細,状態ID,状態,担当者,開始日,期限日,更新日";

/** 作り物の Backlog の CSV を、一時フォルダーに書いてパスを返す。日付は YYYY-MM-DD で渡す */
export function writeCsv(
  rows: {
    key: string;
    title: string;
    status?: "未対応" | "完了";
    assignee?: string;
    start?: string;
    due?: string;
    /** 親課題の列。1行でも渡すと、列を足す */
    parent?: string;
  }[],
): string {
  const dir = mkdtempSync(join(tmpdir(), "tmt-e2e-csv-"));
  const file = join(dir, "issues.csv");
  const withParent = rows.some((row) => row.parent !== undefined);
  const lines = rows.map((row) => {
    const done = row.status === "完了";
    const start = (row.start ?? "").replaceAll("-", "/");
    const due = (row.due ?? "").replaceAll("-", "/");
    return [
      row.key,
      row.title,
      "",
      done ? "4" : "1",
      row.status ?? "未対応",
      row.assignee ?? "",
      start,
      due,
      "2026/01/10 09:30",
      ...(withParent ? [row.parent ?? ""] : []),
    ]
      .map((value) => `"${value}"`)
      .join(",");
  });
  writeFileSync(file, `${CSV_HEAD}${withParent ? ",親課題" : ""}\n${lines.join("\n")}\n`, "utf8");
  return file;
}

/** 案件の範囲で課題の画面を開く */
export async function openBoard(page: Page, project: string, extra = ""): Promise<void> {
  await page.goto(`/?project=${encodeURIComponent(project)}${extra}`);
  await page.getByRole("heading", { level: 2, name: project }).waitFor();
}

/** 見せ方を一覧へ切り替える。開いたときはガントなので、一覧の行を読む前に呼ぶ */
export async function showList(page: Page): Promise<void> {
  await page.getByRole("group", { name: "見せ方" }).getByRole("button", { name: "一覧" }).click();
}

/** 見せ方をガントへ切り替える */
export async function showGantt(page: Page): Promise<void> {
  await page.getByRole("group", { name: "見せ方" }).getByRole("button", { name: "ガント" }).click();
}

/** ガントの行(課題と枝)の題名を、並びのまま返す。枝の行は、頭に「└ 」を付ける */
export async function ganttTitles(page: Page): Promise<string[]> {
  const rows = page.locator(".gantt-row, .gantt-branch");
  const count = await rows.count();
  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const row = rows.nth(i);
    const name = (await row.locator(".gantt-name").textContent()) ?? "";
    const branch = await row.evaluate((el) => el.classList.contains("gantt-branch"));
    result.push(branch ? `└ ${name}` : name);
  }
  return result;
}

/** 課題の画面を開き、一覧へ切り替える */
export async function openList(page: Page, project: string, extra = ""): Promise<void> {
  await openBoard(page, project, extra);
  await showList(page);
}

/** 一覧のタスクの題名を、並びのまま返す */
export async function titles(page: Page): Promise<string[]> {
  return page.locator("table.task-list tbody tr td:nth-child(3) .task-title").allTextContents();
}

/** 更新を押し、裏の更新が終わるのを待つ。描き直すかを確かめられたら、描き直す */
export async function refreshAndRedraw(page: Page): Promise<void> {
  await page.getByRole("button", { name: "更新", exact: true }).click();
  // 202 を受けると、最初の問い合わせまで処理中の印が出る。出る前に「終わった」と見なさないため
  await page.locator(".refreshing").waitFor();
  await waitUntilRefreshed(page);
}

/** 処理中の印が消えるのを待ち、描き直すかの確認が出ていれば描き直す */
export async function waitUntilRefreshed(page: Page): Promise<void> {
  await expect(page.locator(".refreshing")).toHaveCount(0, { timeout: 20_000 });
  const redraw = page.locator(".redraw button", { hasText: "描き直す" });
  if ((await redraw.count()) > 0) await redraw.click();
  await expect(page.locator(".redraw")).toHaveCount(0);
  // 描き直しの state を読み終わるまで待つ(最終更新の文が新しくなる)
  await page.waitForLoadState("networkidle");
}

/** GitHub の REST の課題の1件(アダプターが読む項目だけ) */
export function githubIssue(
  repo: string,
  number: number,
  title: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    number,
    title,
    state: "open",
    assignees: [{ login: "taro" }],
    html_url: `https://github.com/${repo}/issues/${String(number)}`,
    updated_at: "2026-12-10T05:00:00Z",
    ...over,
  };
}

export function gitlabIssue(
  path: string,
  iid: number,
  title: string,
  description = "",
): Record<string, unknown> {
  return {
    iid,
    title,
    description,
    state: "opened",
    assignees: [],
    labels: [],
    milestone: null,
    due_date: null,
    web_url: `https://gitlab.com/${path}/-/issues/${String(iid)}`,
    updated_at: "2026-12-20T05:00:00Z",
  };
}

export function gitlabMergeRequest(
  path: string,
  iid: number,
  title: string,
  description = "",
): Record<string, unknown> {
  return {
    iid,
    title,
    description,
    source_branch: `feature-${String(iid)}`,
    state: "opened",
    draft: false,
    assignees: [],
    web_url: `https://gitlab.com/${path}/-/merge_requests/${String(iid)}`,
    updated_at: "2026-12-20T05:00:00Z",
  };
}

export function gitlabReviewsReply(nodes: unknown[]) {
  return fakeGitlabReviewsReply(nodes);
}

export function gitlabReviewNode(iid: number) {
  return fakeGitlabReviewNode(iid);
}

export function gitlabCommentsReply(
  issues: readonly { iid: number; notes?: readonly string[] }[],
  mergeRequests: readonly { iid: number; notes?: readonly string[] }[],
) {
  const nodes = (items: readonly { iid: number; notes?: readonly string[] }[]) =>
    items.map((item) => ({
      iid: String(item.iid),
      updatedAt: "2026-12-20T06:00:00Z",
      notes: {
        nodes: (item.notes ?? []).map((body) => ({ body, system: false })),
      },
    }));
  return {
    status: 200,
    body: {
      data: {
        project: {
          issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: nodes(issues) },
          mergeRequests: {
            pageInfo: { hasNextPage: false, endCursor: null },
            nodes: nodes(mergeRequests),
          },
        },
      },
    },
  };
}

/** GitHub の状態の GraphQL に、開いている PR がないと答える */
export const NO_PULLS = {
  status: 200,
  body: {
    data: {
      repository: {
        pullRequests: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
      },
    },
  },
};
