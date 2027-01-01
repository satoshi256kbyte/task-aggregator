// 担当者の名寄せの E2E の共通の手順。GitHub は偽のサーバー、Backlog は CSV で、表記の違う担当者の課題を作る。
import type { APIRequestContext, Page } from "@playwright/test";
import type { ApiMember } from "../../../src/core/messages";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
  writeCsv,
} from "../board-support";

export interface Assigned {
  title: string;
  /** GitHub の課題の担当者の login */
  github?: string;
  /** Backlog の CSV の課題の担当者 */
  backlog?: string;
}

/** 課題ごとに、GitHub か Backlog の担当者を1人付けて、案件を作り、一覧で開いて更新する */
export async function openAssignedProject(
  page: Page,
  request: APIRequestContext,
  name: string,
  tasks: Assigned[],
  members: ApiMember[] = [],
): Promise<{ project: string; api: FakeApi }> {
  const project = unique(name);
  const repo = "org/members";
  const github = tasks.filter((t) => t.github !== undefined);
  const api = await fakeServices((req) => {
    if (req.url.startsWith(`/repos/${repo}/issues?`)) {
      return {
        status: 200,
        body: github.map((t, i) =>
          githubIssue(repo, i + 1, t.title, { assignees: [{ login: t.github }] }),
        ),
      };
    }
    if (req.url.startsWith(`/repos/${repo}/issues/comments`)) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  });
  const csv = writeCsv(
    tasks
      .filter((t) => t.backlog !== undefined)
      .map((t, i) => ({
        key: `M-${String(i + 1)}`,
        title: t.title,
        ...(t.backlog === undefined ? {} : { assignee: t.backlog }),
      })),
  );
  await putProjects(
    request,
    [
      {
        name: project,
        sources: [
          `https://github.com/${repo}`,
          { url: "https://example.backlog.com/projects/M", csv },
        ],
      },
    ],
    members,
  );
  await openList(page, project);
  await refreshAndRedraw(page);
  return { project, api };
}

/** 一覧の題名ごとの「担当」の列の文字 */
export async function assigneeOf(page: Page, title: string): Promise<string> {
  const row = page.locator("table.task-list tbody tr", { hasText: title });
  return (await row.locator("td").nth(5).textContent()) ?? "";
}

/** 一覧の題名ごとの「担当」の列のツールチップ */
export async function assigneeTipOf(page: Page, title: string): Promise<string | null> {
  const row = page.locator("table.task-list tbody tr", { hasText: title });
  return row.locator("td").nth(5).getAttribute("title");
}

/** 課題の画面で「名寄せ」を始める。始めると、保存とやめるの操作が出る */
export async function startMatching(page: Page): Promise<void> {
  await page.getByRole("button", { name: "名寄せ", exact: true }).click();
  await page.getByRole("button", { name: "名寄せを保存", exact: true }).waitFor();
}

/** 課題の題名ごとの、担当者の名前の選択ボタン(ガントでも一覧でも、読み上げの名前は同じ) */
export function nameButton(page: Page, title: string, name: string) {
  return page.getByRole("button", { name: `「${title}」の担当者「${name}」を選ぶ`, exact: true });
}

/** 設定の画面の「担当者の対応表」の、名前と表記を行ごとに読む */
export async function memberRows(page: Page): Promise<{ name: string; accounts: string[] }[]> {
  // 設定を読み終えて、受け渡しの行が下書きに入るまで待つ
  await page.locator(".member-row").first().waitFor();
  return page.locator(".member-row").evaluateAll((rows) =>
    rows.map((row) => ({
      name: row.querySelector<HTMLInputElement>("input.member-name")?.value ?? "",
      accounts: [...row.querySelectorAll<HTMLInputElement>("input.member-account")].map(
        (input) => input.value,
      ),
    })),
  );
}
