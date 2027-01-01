import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SourceCache, Task } from "../../../src/core/types";
import { readCache } from "../../../src/db/cache-read";
import { saveCacheSources } from "../../../src/db/cache-write";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";
import { countStaleTasks, deleteStaleTasks } from "../../../src/db/stale-tasks";

const A = "github:github.com/o/a";
const B = "github:github.com/o/b";
const CSV = "backlog:b.example/PROJ";
const TODAY = "2027-01-01";

let dir: string;
let db: Db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-stale-db-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    kind: "issue",
    service: "github",
    title: id,
    status: "closed",
    closed: true,
    parentId: null,
    assignees: ["a"],
    tags: ["t"],
    milestones: ["m"],
    start: null,
    due: null,
    closedAt: "2020-01-01",
    url: `https://github.com/o/r/issues/${id}`,
    updatedAt: "2020-01-02T00:00:00Z",
    refs: ["github:github.com/o/r#2"],
    commentRefs: [],
    review: null,
    ...over,
  };
}

function save(key: string, tasks: Task[]): void {
  const entry: SourceCache = {
    fetchedAt: "2026-12-10T00:00:00Z",
    complete: true,
    tasks,
    commentsSince: "2026-12-09T00:00:00Z",
    refetch: null,
  };
  saveCacheSources(db, { version: 5, sources: { [key]: entry } }, [key], new Set([A, B, CSV]));
}

const rowCount = (table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

function seed(): void {
  save(A, [
    task("old-1"),
    task("old-2"),
    task("recent", { closedAt: "2026-12-30" }),
    task("open", { closed: false, closedAt: null, updatedAt: "2019-01-01T00:00:00Z" }),
  ]);
  save(B, [task("b-old")]);
  save(CSV, [task("csv-old")]);
}

describe("countStaleTasks", () => {
  it("取得元ごとの件数と合計と控え全体の件数を返し、keys にない取得元は数えない", () => {
    seed();
    const counts = countStaleTasks(db, [A, B], TODAY, 365);
    expect(counts.sources).toEqual([
      { cacheKey: A, count: 2 },
      { cacheKey: B, count: 1 },
    ]);
    expect(counts.total).toBe(3);
    expect(counts.cacheTotal).toBe(6);
  });

  it("数えても何も変えない", () => {
    seed();
    const before = readCache(db);
    countStaleTasks(db, [A, B], TODAY, 365);
    expect(readCache(db)).toEqual(before);
  });
});

describe("deleteStaleTasks", () => {
  it("対象と、その担当者、タグ、マイルストーン、参照だけを消し、取得元の項目は変えない", () => {
    seed();
    const result = deleteStaleTasks(db, [A, B], TODAY, 365, 3);
    expect(result).toEqual({ kind: "deleted", deleted: 3, remaining: 3 });
    const cache = readCache(db);
    expect(cache.sources[A]?.tasks.map((t) => t.id)).toEqual(["recent", "open"]);
    expect(cache.sources[B]?.tasks).toEqual([]);
    expect(cache.sources[CSV]?.tasks.map((t) => t.id)).toEqual(["csv-old"]);
    expect(cache.sources[A]?.fetchedAt).toBe("2026-12-10T00:00:00Z");
    expect(cache.sources[A]?.commentsSince).toBe("2026-12-09T00:00:00Z");
    expect(rowCount("source_cache")).toBe(3);
    for (const table of ["task_tags", "task_assignees", "task_milestones", "task_refs"]) {
      expect(rowCount(table), table).toBe(3);
    }
  });

  it("確かめた件数と違えば、何も消さずに、数え直した件数を返す", () => {
    seed();
    const before = readCache(db);
    const result = deleteStaleTasks(db, [A, B], TODAY, 365, 2);
    expect(result).toMatchObject({ kind: "changed", counts: { total: 3 } });
    expect(readCache(db)).toEqual(before);
  });

  it("対象が0件で0件と確かめたなら、何も消さず消した件数は0", () => {
    seed();
    expect(deleteStaleTasks(db, [A], TODAY, 3650, 0)).toEqual({
      kind: "deleted",
      deleted: 0,
      remaining: 6,
    });
  });

  it("途中で失敗したら、何も消えない(参照の行を消すところで失敗させる)", () => {
    seed();
    db.exec(
      `CREATE TRIGGER fail_refs BEFORE DELETE ON task_refs
       WHEN old.task_id = 'old-2' BEGIN SELECT RAISE(ABORT, 'boom'); END`,
    );
    const before = readCache(db);
    const counts = ["tasks", "task_tags", "task_assignees", "task_milestones", "task_refs"].map(
      rowCount,
    );
    expect(() => deleteStaleTasks(db, [A, B], TODAY, 365, 3)).toThrow();
    expect(readCache(db)).toEqual(before);
    expect(
      ["tasks", "task_tags", "task_assignees", "task_milestones", "task_refs"].map(rowCount),
    ).toEqual(counts);
  });
});
