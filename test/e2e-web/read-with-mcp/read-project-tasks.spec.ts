import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect, test } from "@playwright/test";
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
  titles,
} from "../board-support";
import { callTool, connectMcp, titlesOf } from "./support";

let api: FakeApi;
let client: Client | undefined;
test.afterEach(async () => {
  await client?.close();
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を、127.0.0.1 の偽のサーバーにする
test.describe("read-with-mcp/read-project-tasks", () => {
  test("AI のクライアントが、案件の一覧と案件の課題を読むと、画面と同じ課題が同じ並びで、取った時刻とエラーとともに返る。取りに行かない", async ({
    page,
    request,
    baseURL,
  }) => {
    const project = unique("MCP で読む");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/mcp/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/mcp", 2, "期限が先", {
              milestone: { title: "M", due_on: `${daysFromToday(9)}T00:00:00Z` },
            }),
            githubIssue("org/mcp", 1, "期限が近い", {
              milestone: { title: "M", due_on: `${daysFromToday(2)}T00:00:00Z` },
            }),
            {
              ...githubIssue("org/mcp", 3, "つながった PR"),
              pull_request: { merged_at: null },
              draft: false,
              body: "closes #1",
            },
          ],
        };
      }
      if (req.url.startsWith("/repos/org/mcp/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/mcp"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const onScreen = await titles(page);
    const before = api.count();

    client = await connectMcp(baseURL);
    const projects = await callTool(client, "list_projects");
    const found = (projects.value["projects"] as { name: string; sources: unknown[] }[]).find(
      (p) => p.name === project,
    );
    expect(found?.sources).toEqual([
      { key: "github:github.com/org/mcp", service: "github", label: "org/mcp" },
    ]);

    const tasks = await callTool(client, "list_tasks", { project });
    expect(tasks.isError).toBe(false);
    expect(titlesOf(tasks.value).sort()).toEqual(onScreen.sort());
    expect(onScreen.sort()).toEqual(["期限が近い", "期限が先", "つながった PR"].sort());
    expect(tasks.value["links"]).toEqual([
      {
        issueId: "github:github.com/org/mcp#1",
        branchId: "github:github.com/org/mcp#3",
        strength: "body",
      },
    ]);
    const sources = tasks.value["sources"] as { fetchedAt: string | null; error: unknown }[];
    expect(sources).toHaveLength(1);
    expect(sources[0]?.fetchedAt).not.toBeNull();
    expect(sources[0]?.error).toBeNull();

    const status = await callTool(client, "get_source_status", { project });
    expect(status.value["sources"]).toEqual(sources);

    const one = await callTool(client, "get_task", { id: "github:github.com/org/mcp#2" });
    expect((one.value["task"] as { title: string }).title).toBe("期限が先");

    expect(api.count()).toBe(before);
  });
});
