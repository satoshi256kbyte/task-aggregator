import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
} from "../board-support";
import { callTool, connectMcp } from "./support";

let api: FakeApi;
let client: Client | undefined;
test.afterEach(async () => {
  await client?.close();
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を、127.0.0.1 の偽のサーバーにする
test.describe("read-with-mcp/refuse-changing-settings", () => {
  test("ツールは読み取りの4つだけで、一覧にないツールは断られ、MCP を呼んでも設定と控えは変わらない", async ({
    page,
    request,
    baseURL,
  }) => {
    const project = unique("MCP で変えない");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/ro/issues?")) {
        return { status: 200, body: [githubIssue("org/ro", 1, "課題")] };
      }
      if (req.url.startsWith("/repos/org/ro/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/ro"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const settings = async () => (await request.get("/api/settings")).json() as Promise<unknown>;
    const state = async () =>
      (await request.get(`/api/state?project=${encodeURIComponent(project)}`)).json() as Promise<{
        tasks: unknown[];
        refresh: { generation: number };
      }>;
    const settingsBefore = await settings();
    const stateBefore = await state();
    const before = api.count();

    client = await connectMcp(baseURL);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      ["get_source_status", "get_task", "list_projects", "list_tasks"].sort(),
    );
    for (const tool of tools) expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);

    for (const name of ["update_settings", "put_settings", "refresh", "refetch"]) {
      const result = await callTool(client, name, { project });
      expect(result.isError, name).toBe(true);
    }
    await callTool(client, "list_tasks", { project });
    await callTool(client, "get_source_status", { project });

    expect(await settings()).toEqual(settingsBefore);
    const stateAfter = await state();
    expect(stateAfter.tasks).toEqual(stateBefore.tasks);
    expect(stateAfter.refresh.generation).toBe(stateBefore.refresh.generation);
    expect(api.count()).toBe(before);
  });
});
