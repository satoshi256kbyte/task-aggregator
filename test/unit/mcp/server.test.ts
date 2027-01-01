import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardState, BoardTask } from "../../../src/core/messages";
import type { McpReader } from "../../../src/mcp/reader";
import { createMcpServer, TOOL_NAMES } from "../../../src/mcp/server";

function task(id: string, over: Partial<BoardTask> = {}): BoardTask {
  return {
    id,
    kind: "issue",
    service: "github",
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    ...over,
  };
}

let generation = 1;
const TASKS = Array.from({ length: 5 }, (_, i) =>
  task(String(i + 1), {
    tags: i % 2 === 0 ? ["bug"] : [],
    openUrl: `https://github.com/o/r/issues/${String(i + 1)}?x=1`,
  }),
);

function boardOf(project: string): BoardState | null {
  if (project !== "案件A") return null;
  return {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: TASKS,
    sources: [
      {
        sourceKey: "github:github.com/o/r",
        sourceLabel: "o/r",
        service: "github",
        fetchedAt: "2026-12-10T00:00:00Z",
        error: null,
      },
    ],
    links: [{ issueId: "1", branchId: "9", strength: "body" }],
    refresh: { running: false, done: 0, total: 0, generation, finishedAt: null, failed: [] },
  };
}

const reader: McpReader = {
  projects: () => [
    {
      name: "案件A",
      key: "ACME",
      sources: [{ key: "github:github.com/o/r", service: "github", label: "o/r" }],
    },
  ],
  board: boardOf,
};

let client: Client | undefined;
afterEach(async () => {
  await client?.close();
  generation = 1;
});

async function connect(): Promise<Client> {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(reader).connect(serverSide);
  client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(clientSide);
  return client;
}

type Result = Awaited<ReturnType<Client["callTool"]>>;
const structured = (result: Result) => result.structuredContent as Record<string, unknown>;

async function call(name: string, args: Record<string, unknown> = {}): Promise<Result> {
  const c = await connect();
  return c.callTool({ name, arguments: args });
}

describe("ツールの一覧(docs/MCP.md「ツール」)", () => {
  it("読み取りの4つだけで、どれも読み取りだけの印を持つ", async () => {
    const c = await connect();
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ["get_source_status", "get_task", "list_projects", "list_tasks"].sort(),
    );
    expect(TOOL_NAMES).toHaveLength(4);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
    }
  });

  it("一覧にないツールは断る", async () => {
    const result = await call("update_settings", { project: "案件A" });
    expect(result.isError).toBe(true);
  });
});

describe("list_projects", () => {
  it("案件の名前、キー、取得元を返し、構造化した値と文字列の JSON が同じ", async () => {
    const result = await call("list_projects");
    expect(structured(result)).toEqual({
      projects: [
        {
          name: "案件A",
          key: "ACME",
          sources: [{ key: "github:github.com/o/r", service: "github", label: "o/r" }],
        },
      ],
    });
    const text = (result.content as { type: string; text: string }[])[0];
    expect(text?.type).toBe("text");
    expect(JSON.parse(text?.text ?? "null")).toEqual(structured(result));
  });
});

describe("list_tasks", () => {
  it("画面と同じ並びで、取得元の状態とつながりを添え、URL のクエリを外す", async () => {
    const out = structured(await call("list_tasks", { project: "案件A" }));
    const tasks = out["tasks"] as { id: string; url: string }[];
    expect(tasks.map((t) => t.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(tasks[0]?.url).toBe("https://github.com/o/r/issues/1");
    expect(out["links"]).toEqual([{ issueId: "1", branchId: "9", strength: "body" }]);
    expect(out["sources"]).toEqual([
      {
        sourceKey: "github:github.com/o/r",
        label: "o/r",
        service: "github",
        fetchedAt: "2026-12-10T00:00:00Z",
        complete: true,
        error: null,
        comments: null,
        reviewFailed: false,
      },
    ]);
    expect(out["nextCursor"]).toBeNull();
  });

  it("limit と cursor でページを送り、タグで絞れる", async () => {
    const c = await connect();
    const first = structured(
      await c.callTool({ name: "list_tasks", arguments: { project: "案件A", limit: 2 } }),
    );
    expect((first["tasks"] as { id: string }[]).map((t) => t.id)).toEqual(["1", "2"]);
    const next = structured(
      await c.callTool({
        name: "list_tasks",
        arguments: { project: "案件A", limit: 2, cursor: first["nextCursor"] },
      }),
    );
    expect((next["tasks"] as { id: string }[]).map((t) => t.id)).toEqual(["3", "4"]);
    const tagged = structured(
      await c.callTool({ name: "list_tasks", arguments: { project: "案件A", tags: ["BUG"] } }),
    );
    expect((tagged["tasks"] as { id: string }[]).map((t) => t.id)).toEqual(["1", "3", "5"]);
  });

  it("match で組み合わせ方を選べ、cursor は match も含めた同じ入力でだけ使える", async () => {
    const c = await connect();
    const byKind = structured(
      await c.callTool({
        name: "list_tasks",
        arguments: { project: "案件A", tags: ["bug"], assignees: ["山田"] },
      }),
    );
    // 担当者の指定はどのタスクにも当てはまらないので、標準(違う種類はすべて)では0件
    const omitted = (byKind["tasks"] as { id: string }[]).map((t) => t.id);
    expect(omitted).toEqual([]);
    const explicit = structured(
      await c.callTool({
        name: "list_tasks",
        arguments: { project: "案件A", tags: ["bug"], assignees: ["山田"], match: "by-kind" },
      }),
    );
    expect((explicit["tasks"] as { id: string }[]).map((t) => t.id)).toEqual(omitted);
    const any = structured(
      await c.callTool({
        name: "list_tasks",
        arguments: { project: "案件A", tags: ["bug"], assignees: ["山田"], match: "any", limit: 1 },
      }),
    );
    expect((any["tasks"] as { id: string }[]).map((t) => t.id)).toEqual(["1"]);
    const cursor = any["nextCursor"];
    expect(cursor).not.toBeNull();
    const mismatch = await c.callTool({
      name: "list_tasks",
      arguments: {
        project: "案件A",
        tags: ["bug"],
        assignees: ["山田"],
        match: "all",
        limit: 1,
        cursor,
      },
    });
    expect(structured(mismatch)).toEqual({ error: "invalid-cursor" });
  });

  it("別の入力の cursor と、控えが変わったあとの cursor は invalid-cursor で断る", async () => {
    const c = await connect();
    const first = structured(
      await c.callTool({ name: "list_tasks", arguments: { project: "案件A", limit: 2 } }),
    );
    const other = await c.callTool({
      name: "list_tasks",
      arguments: { project: "案件A", limit: 3, cursor: first["nextCursor"] },
    });
    expect(other.isError).toBe(true);
    expect(structured(other)).toEqual({ error: "invalid-cursor" });
    generation = 2;
    const changed = await c.callTool({
      name: "list_tasks",
      arguments: { project: "案件A", limit: 2, cursor: first["nextCursor"] },
    });
    expect(structured(changed)).toEqual({ error: "invalid-cursor" });
  });

  it("知らない案件、案件にない取得元とサービスは not-found", async () => {
    for (const args of [
      { project: "ない案件" },
      { project: "案件A", source: "github:github.com/x/y" },
      { project: "案件A", service: "gitlab" },
    ]) {
      const result = await call("list_tasks", args);
      expect(result.isError, JSON.stringify(args)).toBe(true);
      expect(structured(result)).toEqual({ error: "not-found" });
    }
  });

  it("入力の型と上限を外れたら断る", async () => {
    for (const args of [
      {},
      { project: "案件A", limit: 0 },
      { project: "案件A", limit: 201 },
      { project: "案件A", limit: 1.5 },
      { project: "案件A", service: "jira" },
      { project: "案件A", service: "github", source: "github:github.com/o/r" },
      { project: "案件A", tags: Array.from({ length: 21 }, (_, i) => `t${String(i)}`) },
      { project: "案件A", assignees: ["x".repeat(101)] },
      { project: "案件A", closed: "yes" },
      { project: "案件A", match: "some" },
    ]) {
      const result = await call("list_tasks", args);
      expect(result.isError, JSON.stringify(args).slice(0, 80)).toBe(true);
    }
  });
});

describe("get_task と get_source_status", () => {
  it("get_task は、どの案件の課題でも id で1件を返す。ない id は not-found", async () => {
    const found = structured(await call("get_task", { id: "3" }));
    expect(found["projectName"]).toBe("案件A");
    expect((found["task"] as { id: string }).id).toBe("3");
    expect((found["source"] as { sourceKey: string }).sourceKey).toBe("github:github.com/o/r");
    const missing = await call("get_task", { id: "999" });
    expect(missing.isError).toBe(true);
    expect(structured(missing)).toEqual({ error: "not-found" });
  });

  it("get_source_status は、取得元ごとの取った時刻と、取りきれたかとエラーを返す", async () => {
    const out = structured(await call("get_source_status", { project: "案件A" }));
    expect(out["projectName"]).toBe("案件A");
    expect(out["sources"]).toEqual([
      expect.objectContaining({ fetchedAt: "2026-12-10T00:00:00Z" }),
    ]);
    expect(structured(await call("get_source_status", { project: "ない案件" }))).toEqual({
      error: "not-found",
    });
  });
});
