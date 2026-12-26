import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  writeCsv,
} from "../board-support";

/** GitHub の2件(1件は取得元と違うホストの URL)と、Backlog の CSV の1件の案件を作り、更新して開く */
export async function prepareBoard(
  page: Page,
  context: BrowserContext,
  request: APIRequestContext,
): Promise<{ project: string; api: FakeApi }> {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const project = unique("リンク");
  const csv = writeCsv([{ key: "LINK-1", title: "Backlog の課題", due: daysFromToday(1) }]);
  const api = await fakeServices((req) => {
    if (req.url.startsWith("/repos/org/link/issues?")) {
      return {
        status: 200,
        body: [
          githubIssue("org/link", 1, "[至急] 1件目", {
            milestone: { due_on: `${daysFromToday(2)}T00:00:00Z` },
          }),
          githubIssue("org/link", 2, "開けない課題", {
            html_url: "https://evil.example/org/link/issues/2",
            milestone: { due_on: `${daysFromToday(3)}T00:00:00Z` },
          }),
        ],
      };
    }
    if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  });
  await putProjects(request, [
    {
      name: project,
      sources: [
        "https://github.com/org/link",
        { url: "https://example.backlog.com/projects/LINK", csv },
      ],
    },
  ]);
  await openBoard(page, project);
  await refreshAndRedraw(page);
  return { project, api };
}

export function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}
