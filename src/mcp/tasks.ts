// list_tasks の絞り込みと、MCP が返すタスクと取得元の形(docs/MCP.md、specs/015-mcp-read/research.md R4、R5)。
import type { Link } from "../core/links";
import type { BoardTask, CommentStatus, SourceStatus } from "../core/messages";
import { matchesKeywords } from "../core/search";
import type { Keyword, KeywordKind, MatchMode } from "../core/search";
import type { Service } from "../core/types";

export interface TaskFilter {
  service?: Service;
  source?: string;
  closed?: boolean;
  assignees?: readonly string[];
  milestones?: readonly string[];
  tags?: readonly string[];
  /** 組み合わせ方。省略は by-kind(これまでの決まり) */
  match?: MatchMode;
}

/** 画面へ送るタスクから、元の表記を含むツールチップと、クエリのあるかもしれない URL を外したもの */
// 親子関係(parentId)は、MCP の約束(docs/MCP.md)にないので出さない
export type McpTask = Omit<BoardTask, "assigneeTip" | "openUrl" | "parentId"> & {
  /** 元の課題を開いてよい URL。クエリとフラグメントは外す。開いてよい URL がなければ null */
  url: string | null;
};

export interface McpSource {
  sourceKey: string;
  label: string;
  service: Service;
  /** 一度も取っていなければ null */
  fetchedAt: string | null;
  /** ページの上限に届かず、取りきれているか */
  complete: boolean;
  error: SourceStatus["error"];
  comments: CommentStatus | null;
  reviewFailed: boolean;
}

function keywordsOf(filter: TaskFilter): Keyword[] {
  const pairs: [KeywordKind, readonly string[] | undefined][] = [
    ["assignee", filter.assignees],
    ["milestone", filter.milestones],
    ["tag", filter.tags],
  ];
  return pairs.flatMap(([kind, values]) => (values ?? []).map((value) => ({ kind, value })));
}

/** 並びは変えない。担当者、マイルストーン、タグは、画面の検索ボックスと同じ決まりで当てはめる */
export function filterTasks(tasks: readonly BoardTask[], filter: TaskFilter): BoardTask[] {
  const keywords = keywordsOf(filter);
  return tasks.filter(
    (task) =>
      (filter.service === undefined || task.service === filter.service) &&
      (filter.source === undefined || task.sourceKey === filter.source) &&
      (filter.closed === undefined || task.closed === filter.closed) &&
      matchesKeywords(task, keywords, filter.match),
  );
}

/** URL のクエリとフラグメントは、出力に入れない(docs/MCP.md) */
function withoutQuery(raw: string): string | null {
  try {
    const url = new URL(raw);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

export function toMcpTask(task: BoardTask): McpTask {
  // 外す項目を名前で選ばず、残す項目を並べる。BoardTask に項目が増えたとき、黙って MCP に出さないため
  return {
    id: task.id,
    kind: task.kind,
    service: task.service,
    title: task.title,
    status: task.status,
    closed: task.closed,
    start: task.start,
    due: task.due,
    closedAt: task.closedAt,
    updatedAt: task.updatedAt,
    review: task.review,
    tags: task.tags,
    milestones: task.milestones,
    sourceKey: task.sourceKey,
    sourceLabel: task.sourceLabel,
    assigneeNames: task.assigneeNames,
    url: task.openUrl === undefined ? null : withoutQuery(task.openUrl),
  };
}

/** そのページの課題か PR に触れるつながりだけ */
export function linksFor(links: readonly Link[], page: readonly BoardTask[]): Link[] {
  const ids = new Set(page.map((task) => task.id));
  return links.filter((link) => ids.has(link.issueId) || ids.has(link.branchId));
}

export function toMcpSource(source: SourceStatus): McpSource {
  return {
    sourceKey: source.sourceKey,
    label: source.sourceLabel,
    service: source.service,
    fetchedAt: source.fetchedAt,
    complete: source.incomplete !== true,
    error: source.error,
    comments: source.comments ?? null,
    reviewFailed: source.reviewFailed ?? false,
  };
}
