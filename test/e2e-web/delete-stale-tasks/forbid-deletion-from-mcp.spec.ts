import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw } from "../board-support";
import { callTool, connectMcp } from "../read-with-mcp/support";
import { closedIssue, issuesOf } from "./support";

let api: FakeApi;
let client: Client | undefined;
test.afterEach(async () => {
  await client?.close();
  await api.close();
});

test.describe("delete-stale-tasks/forbid-deletion-from-mcp", () => {
  test("削除のツールは一覧になく、呼んでも断られ、課題を読んでも控えは変わらない", async ({
    page,
    request,
    baseURL,
  }) => {
    const project = unique("MCP で消さない");
    api = await fakeServices(
      issuesOf("org/mcp", () => [closedIssue("org/mcp", 1, "古い完了", "2020-01-01")]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/mcp"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const count = async () =>
      (
        (await (await request.get("/api/stale-tasks?days=365")).json()) as {
          cacheTotal: number;
        }
      ).cacheTotal;
    const before = await count();

    client = await connectMcp(baseURL);
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names.filter((name) => /delete|stale|remove|purge/i.test(name))).toEqual([]);
    for (const name of ["delete_stale_tasks", "delete_tasks", "stale_tasks"]) {
      expect((await callTool(client, name, { project, days: 365 })).isError, name).toBe(true);
    }
    expect((await callTool(client, "list_tasks", { project })).isError).toBe(false);

    expect(await count()).toBe(before);
  });
});
