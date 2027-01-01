// MCP のサーバーに、4つの読み取りのツールを載せる(docs/MCP.md)。トランスポートは http.ts が受け持つ。
// 設定を変えるツールと、更新や外部サービスへの要求を起こすツールは置かない。
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpReader } from "./reader";
import {
  getSourceStatus,
  getTask,
  listProjects,
  listTasks,
  listTasksInput,
  MAX_LIMIT,
  projectInput,
  taskInput,
} from "./tools";

export const TOOL_NAMES = ["list_projects", "list_tasks", "get_task", "get_source_status"] as const;

/** どのツールも、控えを読むだけで、外へ取りに行かない */
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export function createMcpServer(reader: McpReader): McpServer {
  const server = new McpServer({ name: "task-aggregator", version: "1.0.0" });
  server.registerTool(
    "list_projects",
    {
      description: "案件の名前とキーと、取得元(キー、サービス、名前)の一覧を返す。",
      annotations: READ_ONLY,
    },
    () => listProjects(reader),
  );
  server.registerTool(
    "list_tasks",
    {
      description:
        "1つの案件の課題、プルリクエスト、マージリクエストを、画面と同じ並びで返す。前回取った内容だけを返し、取りに行かない。" +
        "サービス、取得元、完了の有無、担当者(名寄せしたあとの名前)、マイルストーン、タグで絞れる。" +
        `match で組み合わせ方を選ぶ(by-kind: 違う種類の指定はすべて、同じ種類の指定はどれか。all: すべて。any: どれか。省略は by-kind)。1回に ${String(MAX_LIMIT)} 件まで。続きは nextCursor を cursor に渡す。`,
      inputSchema: listTasksInput,
      annotations: READ_ONLY,
    },
    (args) => listTasks(reader, args),
  );
  server.registerTool(
    "get_task",
    {
      description: "タスクの id で、1件のタスクと、その取得元の状態を返す。",
      inputSchema: taskInput,
      annotations: READ_ONLY,
    },
    (args) => getTask(reader, args),
  );
  server.registerTool(
    "get_source_status",
    {
      description: "案件の取得元ごとに、前回取った時刻、取りきれたか、エラーを返す。",
      inputSchema: projectInput,
      annotations: READ_ONLY,
    },
    (args) => getSourceStatus(reader, args),
  );
  return server;
}
