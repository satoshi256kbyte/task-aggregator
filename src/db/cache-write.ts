// 課題の控えを SQLite に書く(docs/データ構造.md「控え(SQLite)」)。取得元ごとに1つのトランザクションで入れ直す。
// 読み取り専用の層(MCP)は、このファイルを import できない。
import type { CacheFile, SourceCache, Task } from "../core/types";
import type { Db } from "./open";

export interface SaveCacheResult {
  /** 書けなかった取得元のキー。その取得元は、前の控えのまま */
  failed: string[];
}

function writeSource(db: Db, key: string, source: SourceCache): void {
  // 子の表は外部キーの ON DELETE CASCADE で一緒に消える
  db.prepare("DELETE FROM source_cache WHERE cache_key = ?").run(key);
  db.prepare(
    "INSERT INTO source_cache (cache_key, fetched_at, complete, comments_since) VALUES (?, ?, ?, ?)",
  ).run(key, source.fetchedAt, source.complete ? 1 : 0, source.commentsSince);

  const seen = new Set(source.refetch?.seenIds ?? []);
  const insertTask = db.prepare(
    `INSERT INTO tasks (cache_key, id, kind, service, title, status, closed, parent_id, start, due, closed_at, url,
       updated_at, review_approval, review_ci, review_conflict, seen_in_refetch)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  // 同じ参照や担当者が2回あっても、1つにする(主キーが重なるため)
  const insertRef = db.prepare(
    "INSERT OR IGNORE INTO task_refs (cache_key, task_id, ref, from_comment) VALUES (?, ?, ?, ?)",
  );
  const insertAssignee = db.prepare(
    "INSERT OR IGNORE INTO task_assignees (cache_key, task_id, position, assignee) VALUES (?, ?, ?, ?)",
  );
  const insertTag = db.prepare(
    "INSERT OR IGNORE INTO task_tags (cache_key, task_id, tag) VALUES (?, ?, ?)",
  );
  const insertMilestone = db.prepare(
    "INSERT OR IGNORE INTO task_milestones (cache_key, task_id, position, milestone) VALUES (?, ?, ?, ?)",
  );
  for (const task of source.tasks) {
    const review = task.review;
    insertTask.run(
      key,
      task.id,
      task.kind,
      task.service,
      task.title,
      task.status,
      task.closed ? 1 : 0,
      task.parentId,
      task.start,
      task.due,
      task.closedAt,
      task.url,
      task.updatedAt,
      review?.approval ?? null,
      review?.ci ?? null,
      review === null || review.conflict === null ? null : review.conflict ? 1 : 0,
      seen.has(task.id) ? 1 : 0,
    );
    for (const ref of task.refs) insertRef.run(key, task.id, ref, 0);
    for (const ref of task.commentRefs) insertRef.run(key, task.id, ref, 1);
    task.assignees.forEach((assignee, position) => {
      insertAssignee.run(key, task.id, position, assignee);
    });
    for (const tag of task.tags) insertTag.run(key, task.id, tag);
    task.milestones.forEach((milestone, position) => {
      insertMilestone.run(key, task.id, position, milestone);
    });
  }

  if (source.refetch !== null) {
    db.prepare(
      "INSERT INTO refetch_progress (cache_key, started_at, next, stream) VALUES (?, ?, ?, ?)",
    ).run(key, source.refetch.startedAt, source.refetch.next, source.refetch.stream);
  }
}

/**
 * `keys` の取得元を、`cache` の内容で入れ直す。1つの取得元を1つのトランザクションで書き、
 * 失敗した取得元は前のまま残して、ほかの取得元は続けて書く。
 * そのあと、`usedKeys` にない取得元(どの案件も使っていない取得元)を消す。
 */
export function saveCacheSources(
  db: Db,
  cache: CacheFile,
  keys: readonly string[],
  usedKeys: ReadonlySet<string>,
): SaveCacheResult {
  const failed: string[] = [];
  for (const key of keys) {
    const source = Object.hasOwn(cache.sources, key) ? cache.sources[key] : undefined;
    if (source === undefined) continue;
    try {
      db.transaction(() => {
        writeSource(db, key, source);
      }).immediate();
    } catch {
      // 例外の文には、値が入ることがある。キーだけを返し、文は捨てる
      failed.push(key);
    }
  }
  const rows = db.prepare("SELECT cache_key FROM source_cache").all() as { cache_key: string }[];
  const remove = db.prepare("DELETE FROM source_cache WHERE cache_key = ?");
  db.transaction(() => {
    for (const { cache_key: key } of rows) if (!usedKeys.has(key)) remove.run(key);
  }).immediate();
  return { failed };
}

/**
 * 1つの取得元を、渡された課題で置き換える(CSV の一括取り込み)。1つのトランザクションで入れ替える。
 * `comments_since` は、前のまま残す。置き換えた課題の数を返す。失敗したら、前のままで、例外を投げる
 */
export function replaceSourceTasks(
  db: Db,
  key: string,
  tasks: readonly Task[],
  fetchedAt: string,
): number {
  db.transaction(() => {
    const row = db
      .prepare("SELECT comments_since FROM source_cache WHERE cache_key = ?")
      .get(key) as { comments_since: string | null } | undefined;
    writeSource(db, key, {
      fetchedAt,
      complete: true,
      tasks: [...tasks],
      commentsSince: row?.comments_since ?? null,
      refetch: null,
    });
  }).immediate();
  return tasks.length;
}
