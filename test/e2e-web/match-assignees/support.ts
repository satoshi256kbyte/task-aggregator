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
