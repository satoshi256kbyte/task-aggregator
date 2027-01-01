// 古い課題の数え方と削除(docs/データ構造.md「古い課題の削除」)。手元の控えの行だけを扱い、外へは通信しない。
// 対象の決め方は `core` の `selectStaleTasks` に1つだけ置き、数えるときと消すときで同じものを使う。
import { selectStaleTasks } from "../core/stale-tasks";
import type { StaleCandidate } from "../core/stale-tasks";
import type { Db } from "./open";

export interface StaleCounts {
  /** 控えの単位(`cache_key`)ごとの対象の件数。`keys` の順 */
  sources: { cacheKey: string; count: number }[];
  total: number;
  /** 控え全体の課題の件数(対象でないものと、対象にしない取得元を含む) */
  cacheTotal: number;
}

export type StaleDeleteResult =
  | { kind: "deleted"; deleted: number; remaining: number }
  | { kind: "changed"; counts: StaleCounts };

interface Row {
  id: string;
  kind: string;
  closed: number;
  closed_at: string | null;
  updated_at: string;
}

function staleIds(db: Db, cacheKey: string, today: string, days: number): string[] {
  const rows = db
    .prepare(
      "SELECT id, kind, closed, closed_at, updated_at FROM tasks WHERE cache_key = ? AND closed = 1",
    )
    .all(cacheKey) as Row[];
  const tasks: StaleCandidate[] = rows.map((row) => ({
    id: row.id,
    kind:
      row.kind === "issue"
        ? "issue"
        : row.kind === "merge_request"
          ? "merge_request"
          : "pull_request",
    closed: true,
    closedAt: row.closed_at,
    updatedAt: row.updated_at,
  }));
  return selectStaleTasks(tasks, today, days);
}

function cacheTotal(db: Db): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM tasks").get() as { n: number };
  return row.n;
}

function countsOf(db: Db, keys: readonly string[], today: string, days: number): StaleCounts {
  const sources = keys.map((cacheKey) => ({
    cacheKey,
    count: staleIds(db, cacheKey, today, days).length,
  }));
  return {
    sources,
    total: sources.reduce((sum, s) => sum + s.count, 0),
    cacheTotal: cacheTotal(db),
  };
}

/** 対象を数える。読むだけ。`keys` は、対象にしてよい取得元(CSV の取得元を除いたもの) */
export function countStaleTasks(
  db: Db,
  keys: readonly string[],
  today: string,
  days: number,
): StaleCounts {
  return db.transaction(() => countsOf(db, keys, today, days)).deferred();
}

/**
 * 対象を1つのトランザクションで消す。トランザクションの中で数え直し、合計が `expected` と違えば、何も消さずに
 * 数え直した件数を返す。途中で失敗したら、例外のまま呼び出し側へ渡し、何も消えない。
 * 消さないもの: `source_cache`(`fetched_at`、`comments_since`、`complete`)、`refetch_progress`、設定
 */
export function deleteStaleTasks(
  db: Db,
  keys: readonly string[],
  today: string,
  days: number,
  expected: number,
): StaleDeleteResult {
  const run = db.transaction((): StaleDeleteResult => {
    const counts = countsOf(db, keys, today, days);
    if (counts.total !== expected) return { kind: "changed", counts };
    const statements = ["task_tags", "task_assignees", "task_milestones", "task_refs", "tasks"].map(
      (table) =>
        db.prepare(
          table === "tasks"
            ? "DELETE FROM tasks WHERE cache_key = ? AND id = ?"
            : `DELETE FROM ${table} WHERE cache_key = ? AND task_id = ?`,
        ),
    );
    let deleted = 0;
    for (const cacheKey of keys) {
      for (const id of staleIds(db, cacheKey, today, days)) {
        for (const statement of statements) statement.run(cacheKey, id);
        deleted += 1;
      }
    }
    return { kind: "deleted", deleted, remaining: cacheTotal(db) };
  });
  return run.immediate();
}
