// マイルストーンの名寄せの E2E の共通の手順。GitHub は偽のサーバーで、名前の違うマイルストーンを持つ課題を作る。
import type { APIRequestContext, Page } from "@playwright/test";
import type { ApiMilestoneGroup } from "../../../src/core/messages";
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

const REPO = "org/milestones";

const milestone = (title: string, days: number) => ({
  title,
  due_on: `${daysFromToday(days)}T00:00:00Z`,
});

/** 課題を4つ。v1.2 の意味のマイルストーンが、違う名前で2つの課題にあり、もう1つは別のリリース */
export function startMilestoneFake(): Promise<FakeApi> {
  return fakeServices((req) => {
    if (req.url.startsWith(`/repos/${REPO}/issues?`)) {
      return {
        status: 200,
        body: [
          githubIssue(REPO, 1, "ログインを直す", { milestone: milestone("v1.2 リリース", 3) }),
          githubIssue(REPO, 2, "一覧を速く", { milestone: milestone("release-1.2", 5) }),
          githubIssue(REPO, 3, "設定を足す", { milestone: milestone("v2.0", 10) }),
          githubIssue(REPO, 4, "題名だけの課題", { milestone: milestone("v1.2", 12) }),
        ],
      };
    }
    if (req.url.startsWith(`/repos/${REPO}/issues/comments`)) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  });
}

export const ALL_TITLES = ["ログインを直す", "一覧を速く", "設定を足す", "題名だけの課題"];

/** 案件を入れ、一覧で開いて、控えを作る。案件の名前を返す */
export async function openMilestoneProject(
  page: Page,
  request: APIRequestContext,
  name: string,
  groups: ApiMilestoneGroup[] = [],
): Promise<string> {
  const project = unique(name);
  await putProjects(
    request,
    [{ name: project, sources: [`https://github.com/${REPO}`] }],
    [],
    groups,
  );
  await openList(page, project);
  await refreshAndRedraw(page);
  return project;
}

/** 課題の画面で「名寄せ」を始め、種類にマイルストーンを選ぶ */
export async function startMilestoneMatching(page: Page): Promise<void> {
  await page.getByRole("button", { name: "名寄せ", exact: true }).click();
  await page.getByRole("radio", { name: "マイルストーン", exact: true }).check();
  await page.getByRole("button", { name: "名寄せを保存", exact: true }).waitFor();
}

/** 課題の題名ごとの、マイルストーンの名前の選択ボタン */
export function milestoneButton(page: Page, title: string, name: string) {
  return page.getByRole("button", {
    name: `「${title}」のマイルストーン「${name}」を選ぶ`,
    exact: true,
  });
}

/** 設定の画面の「マイルストーンの組」の、題と名前を行ごとに読む */
export async function groupRows(page: Page): Promise<{ name: string; milestones: string[] }[]> {
  await page.locator(".milestone-group-row").first().waitFor();
  return page.locator(".milestone-group-row").evaluateAll((rows) =>
    rows.map((row) => ({
      name: row.querySelector<HTMLInputElement>("input.milestone-group-name")?.value ?? "",
      milestones: [
        ...row.querySelectorAll<HTMLInputElement>("input.milestone-group-milestone"),
      ].map((input) => input.value),
    })),
  );
}
