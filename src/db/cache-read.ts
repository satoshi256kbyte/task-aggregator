// 課題の控えを SQLite から読み、進行の論理が使う `CacheFile` の形にする(docs/データ構造.md「控え(SQLite)」)。
// 読むだけ。MCP からも使える。
import { cleanAssignees, cleanMilestones, cleanTags, toDate } from "../core/normalize";
import { isSameSourceParent } from "../core/parent";
import { isValidNext } from "../core/refetch-position";
import { isRef, MAX_REFS } from "../core/refs";
import type {
  CacheFile,
  PullRequestState,
  RefetchProgress,
  Service,
  SourceCache,
  Task,
  TaskKind,
} from "../core/types";
import type { Db } from "./open";

interface SourceRow {
  cache_key: string;
  fetched_at: string;
  complete: number;
  comments_since: string | null;
}

interface TaskRow {
  cache_key: string;
  id: string;
  kind: string;
  service: string;
  title: string;
  status: string;
  closed: number;
  parent_id: string | null;
  start: string | null;
  due: string | null;
  closed_at: string | null;
  url: string;
  updated_at: string;
  review_approval: string | null;
  review_ci: string | null;
  review_conflict: number | null;
  seen_in_refetch: number;
}

interface ProgressRow {
  cache_key: string;
  started_at: string;
  next: string;
  stream: string;
}

/** 取得元の控え全体を使わない外れ。その取得元だけを空から始める */
class SourceShapeError extends Error {}

const isTaskKind = (value: string): value is TaskKind =>
  value === "issue" || value === "pull_request" || value === "merge_request";

const isService = (value: string): value is Service =>
  value === "backlog" || value === "github" || value === "gitlab";

/** 3列のどれかが外れたら、3列とも null にする(行は捨てない) */
function reviewOf(row: TaskRow): PullRequestState | null {
  const { review_approval: approval, review_ci: ci, review_conflict: conflict } = row;
  if (approval === null) return null;
  if (approval !== "approved" && approval !== "changes_requested" && approval !== "none") {
    return null;
  }
  if (ci !== null && ci !== "success" && ci !== "failure" && ci !== "running") return null;
  if (conflict !== null && conflict !== 0 && conflict !== 1) return null;
  return { approval, ci, conflict: conflict === null ? null : conflict === 1 };
}

/** 完了した課題で、`YYYY-MM-DD` の有効な日付だけ。ほかは null */
function closedAtOf(row: TaskRow, kind: TaskKind, closed: boolean): string | null {
  if (kind !== "issue" || !closed || row.closed_at === null) return null;
  return toDate(row.closed_at) === row.closed_at && row.closed_at.length === 10
    ? row.closed_at
    : null;
}

/** 課題で、同じ取得元の別の課題を指すときだけ親にする。ほかは null(行は捨てない) */
function parentIdOf(row: TaskRow, kind: TaskKind): string | null {
  const parent = row.parent_id;
  if (kind !== "issue" || typeof parent !== "string" || parent === "") return null;
  return isSameSourceParent(row.id, parent) ? parent : null;
}

/** 子の表の行を、タスクごとに、入れた順でまとめる */
function groupBy<R extends { task_id: string }>(rows: readonly R[]): Map<string, R[]> {
  const groups = new Map<string, R[]>();
  for (const row of rows) {
    const list = groups.get(row.task_id);
    if (list === undefined) groups.set(row.task_id, [row]);
    else list.push(row);
  }
  return groups;
}

function readSource(db: Db, source: SourceRow): SourceCache {
  const key = source.cache_key;
  const taskRows = db
    .prepare("SELECT * FROM tasks WHERE cache_key = ? ORDER BY rowid")
    .all(key) as TaskRow[];
  const refRows = groupBy(
    db
      .prepare(
        "SELECT task_id, ref, from_comment FROM task_refs WHERE cache_key = ? ORDER BY rowid",
      )
      .all(key) as { task_id: string; ref: string; from_comment: number }[],
  );
  const assigneeRows = groupBy(
    db
      .prepare(
        "SELECT task_id, assignee FROM task_assignees WHERE cache_key = ? ORDER BY position, rowid",
      )
      .all(key) as { task_id: string; assignee: string }[],
  );

  const tagRows = groupBy(
    db
      .prepare("SELECT task_id, tag FROM task_tags WHERE cache_key = ? ORDER BY rowid")
      .all(key) as { task_id: string; tag: string }[],
  );
  const milestoneRows = groupBy(
    db
      .prepare(
        "SELECT task_id, milestone FROM task_milestones WHERE cache_key = ? ORDER BY position, rowid",
      )
      .all(key) as { task_id: string; milestone: string }[],
  );

  const seenIds: string[] = [];
  const tasks: Task[] = taskRows.map((row) => {
    if (!isTaskKind(row.kind) || !isService(row.service)) throw new SourceShapeError();
    const closed = row.closed === 1;
    const refs = refRows.get(row.id) ?? [];
    const pick = (fromComment: number): string[] =>
      refs
        .filter((r) => r.from_comment === fromComment && isRef(r.ref))
        .map((r) => r.ref)
        .slice(0, MAX_REFS);
    if (row.seen_in_refetch === 1) seenIds.push(row.id);
    return {
      id: row.id,
      kind: row.kind,
      service: row.service,
      title: row.title,
      status: row.status,
      closed,
      parentId: parentIdOf(row, row.kind),
      assignees: cleanAssignees((assigneeRows.get(row.id) ?? []).map((r) => r.assignee)),
      tags: cleanTags((tagRows.get(row.id) ?? []).map((r) => r.tag)),
      milestones: cleanMilestones((milestoneRows.get(row.id) ?? []).map((r) => r.milestone)),
      start: row.start,
      due: row.due,
      closedAt: closedAtOf(row, row.kind, closed),
      url: row.url,
      updatedAt: row.updated_at,
      refs: pick(0),
      commentRefs: pick(1),
      review: reviewOf(row),
    };
  });

  const progress = db.prepare("SELECT * FROM refetch_progress WHERE cache_key = ?").get(key) as
    ProgressRow | undefined;
  let refetch: RefetchProgress | null = null;
  if (progress !== undefined) {
    if (progress.stream !== "issues" && progress.stream !== "merge_requests") {
      throw new SourceShapeError();
    }
    if (!isValidNext(key, progress.next)) throw new SourceShapeError();
    refetch = {
      startedAt: progress.started_at,
      next: progress.next,
      stream: progress.stream,
      seenIds,
    };
  }

  return {
    fetchedAt: source.fetched_at,
    complete: source.complete === 1,
    tasks,
    commentsSince: source.comments_since,
    refetch,
  };
}

/** 全部の取得元の控えを読む。形の外れた取得元は入れない(その取得元は、空から始める) */
export function readCache(db: Db): CacheFile {
  const sources: Record<string, SourceCache> = {};
  const rows = db.prepare("SELECT * FROM source_cache ORDER BY rowid").all() as SourceRow[];
  for (const row of rows) {
    try {
      // 取得元のキーは利用者の設定から来るので、__proto__ でもプロトタイプを書き換えない
      Object.defineProperty(sources, row.cache_key, {
        value: readSource(db, row),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    } catch (error) {
      if (!(error instanceof SourceShapeError)) throw error;
    }
  }
  return { version: 5, sources };
}

/**
 * 控えの最後の取得の時刻(ミリ秒)。一度も取っていなければ 0。
 * 起動したときの `generation` に使う。前のプロセスで描いた画面と比べて、増えたかどうかが分かるため
 */
export function lastFetchedAt(db: Db): number {
  const row = db.prepare("SELECT MAX(fetched_at) AS at FROM source_cache").get() as
    { at: string | null } | undefined;
  const at = row?.at ?? null;
  const ms = at === null ? Number.NaN : Date.parse(at);
  return Number.isNaN(ms) ? 0 : ms;
}

/** 取得元の最後に取った時刻(ミリ秒)。まだ取っていなければ undefined */
export function fetchedAtOfSource(db: Db, key: string): number | undefined {
  const row = db.prepare("SELECT fetched_at FROM source_cache WHERE cache_key = ?").get(key) as
    { fetched_at: string } | undefined;
  if (row === undefined) return undefined;
  const time = Date.parse(row.fetched_at);
  return Number.isNaN(time) ? undefined : time;
}
