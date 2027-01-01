// 4つの読み取りのツールの入力の検査と、出力の形(docs/MCP.md「ツール」、specs/015-mcp-read/contracts/mcp-tools.md)。
// 出力は構造化した JSON。外から来た文字(題名、状態、担当)を、文の中に混ぜない。
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { fingerprint, paginate } from "./cursor";
import type { McpReader } from "./reader";
import { filterTasks, linksFor, toMcpSource, toMcpTask } from "./tasks";
import type { TaskFilter } from "./tasks";

export const MAX_LIMIT = 200;
const MAX_KEYWORDS = 20;
const MAX_KEYWORD_LENGTH = 100;
const MAX_TEXT_LENGTH = 1000;

export type ToolError = "not-found" | "invalid-cursor" | "invalid-input";

function ok(value: Record<string, unknown>): CallToolResult {
  // structuredContent を読まないクライアントのために、同じ JSON を文字列でも返す
  return { content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value };
}

/** 失敗の本文は、決まった語だけ。要求の値を入れない */
function fail(error: ToolError): CallToolResult {
  return { ...ok({ error }), isError: true };
}

const keywordList = z.array(z.string().min(1).max(MAX_KEYWORD_LENGTH)).max(MAX_KEYWORDS).optional();

export const listTasksInput = {
  project: z.string().min(1).max(MAX_TEXT_LENGTH),
  service: z.enum(["backlog", "github", "gitlab"]).optional(),
  source: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
  closed: z.boolean().optional(),
  assignees: keywordList,
  milestones: keywordList,
  tags: keywordList,
  match: z.enum(["by-kind", "all", "any"]).optional(),
  limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
  cursor: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
};
type ListTasksArgs = z.infer<z.ZodObject<typeof listTasksInput>>;

export const projectInput = { project: z.string().min(1).max(MAX_TEXT_LENGTH) };
export const taskInput = { id: z.string().min(1).max(MAX_TEXT_LENGTH) };

export function listProjects(reader: McpReader): CallToolResult {
  return ok({ projects: reader.projects() });
}

function filterOf(args: ListTasksArgs): TaskFilter {
  // exactOptionalPropertyTypes のため、値のある項目だけを入れる
  return {
    ...(args.service === undefined ? {} : { service: args.service }),
    ...(args.source === undefined ? {} : { source: args.source }),
    ...(args.closed === undefined ? {} : { closed: args.closed }),
    ...(args.assignees === undefined ? {} : { assignees: args.assignees }),
    ...(args.milestones === undefined ? {} : { milestones: args.milestones }),
    ...(args.tags === undefined ? {} : { tags: args.tags }),
    ...(args.match === undefined ? {} : { match: args.match }),
  };
}

export function listTasks(reader: McpReader, args: ListTasksArgs): CallToolResult {
  // 取得元はサービスの中の1つなので、両方を渡す意味はない。食い違いを黙って選ばないよう断る
  if (args.service !== undefined && args.source !== undefined) return fail("invalid-input");
  const board = reader.board(args.project);
  if (board === null) return fail("not-found");
  const sources = board.sources.filter(
    (s) =>
      (args.service === undefined || s.service === args.service) &&
      (args.source === undefined || s.sourceKey === args.source),
  );
  if ((args.service !== undefined || args.source !== undefined) && sources.length === 0) {
    return fail("not-found");
  }
  const filter = filterOf(args);
  const limit = args.limit ?? MAX_LIMIT;
  const page = paginate(
    filterTasks(board.tasks, filter),
    args.cursor === undefined ? { limit } : { limit, cursor: args.cursor },
    fingerprint({ project: args.project, ...filter, limit }),
    board.refresh.generation,
  );
  if (!page.ok) return fail("invalid-cursor");
  return ok({
    projectName: board.projectName,
    tasks: page.items.map(toMcpTask),
    links: linksFor(board.links, page.items),
    sources: sources.map(toMcpSource),
    nextCursor: page.nextCursor,
  });
}

/** 同じ取得元が2つの案件にあるときは、設定の並びで先の案件のものを返す */
export function getTask(reader: McpReader, args: { id: string }): CallToolResult {
  for (const project of reader.projects()) {
    const board = reader.board(project.name);
    if (board === null) continue;
    const task = board.tasks.find((t) => t.id === args.id);
    if (task === undefined) continue;
    const source = board.sources.find((s) => s.sourceKey === task.sourceKey);
    return ok({
      projectName: board.projectName,
      task: toMcpTask(task),
      source: source === undefined ? null : toMcpSource(source),
    });
  }
  return fail("not-found");
}

export function getSourceStatus(reader: McpReader, args: { project: string }): CallToolResult {
  const board = reader.board(args.project);
  if (board === null) return fail("not-found");
  return ok({ projectName: board.projectName, sources: board.sources.map(toMcpSource) });
}
