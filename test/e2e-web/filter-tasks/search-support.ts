// 検索ボックスの E2E が使う、担当者、マイルストーン、タグを持つ偽の GitHub と、その案件。
import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
} from "../board-support";

const REPO = "org/search";

const milestone = (title: string, days: number) => ({
  title,
  due_on: `${daysFromToday(days)}T00:00:00Z`,
});
const labels = (...names: string[]) => names.map((name) => ({ name }));
const logins = (...names: string[]) => names.map((login) => ({ login }));

/**
 * 課題3つと PR 1つ。taro と t-yamada は、担当者の対応表で「山田 太郎」にまとめる。
 * 一覧の並びは、期限の順に「ログインを直す」「一覧を速く」「設定を足す」、期限のない「ログインの PR」
 */
export function startSearchFake(): Promise<FakeApi> {
  return fakeServices((req) => {
    if (req.url.startsWith(`/repos/${REPO}/issues?`)) {
      return {
        status: 200,
        body: [
          githubIssue(REPO, 1, "ログインを直す", {
            assignees: logins("taro"),
            labels: labels("bug"),
            milestone: milestone("v1", 3),
          }),
          githubIssue(REPO, 2, "一覧を速く", {
            assignees: logins("t-yamada", "hanako"),
            labels: labels("ui", "perf"),
            milestone: milestone("v1", 5),
          }),
          githubIssue(REPO, 3, "設定を足す", {
            assignees: logins("hanako"),
            labels: labels("ui"),
            milestone: milestone("v2", 10),
          }),
          {
            ...githubIssue(REPO, 4, "ログインの PR", {
              assignees: logins("taro"),
              labels: labels("bug"),
            }),
            pull_request: { merged_at: null },
            draft: false,
            body: "closes #1",
          },
        ],
      };
    }
    if (req.url.startsWith(`/repos/${REPO}/issues/comments`)) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  });
}

export const ALL_TITLES = ["ログインを直す", "ログインの PR", "一覧を速く", "設定を足す"];

/** 案件を入れ、一覧で開いて、控えを作る。案件の名前を返す */
export async function openSearchProject(
  page: Page,
  request: APIRequestContext,
  name: string,
): Promise<string> {
  const project = unique(name);
  await putProjects(
    request,
    [{ name: project, sources: [`https://github.com/${REPO}`] }],
    [{ name: "山田 太郎", accounts: ["taro", "t-yamada"] }],
  );
  await openList(page, project);
  await refreshAndRedraw(page);
  return project;
}

export function searchBox(page: Page) {
  return page.getByRole("combobox", { name: "担当者、マイルストーン、タグで絞る" });
}

/** 文字を入れ、候補を押してキーワードの札にする */
export async function pickKeyword(page: Page, text: string, option: string): Promise<void> {
  await searchBox(page).fill(text);
  await page
    .getByRole("listbox", { name: "候補" })
    .getByRole("option", { name: option, exact: true })
    .click();
  await expect(page.locator(".keyword-text", { hasText: option })).toHaveCount(1);
}

/** キーワードの札の文字 */
export function keywordTexts(page: Page): Promise<string[]> {
  return page.locator(".keyword-text").allTextContents();
}
