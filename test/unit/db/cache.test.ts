import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CacheFile, SourceCache, Task } from "../../../src/core/types";
import { lastFetchedAt, readCache } from "../../../src/db/cache-read";
import { saveCacheSources } from "../../../src/db/cache-write";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";

let dir: string;
let db: Db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-cache-db-"));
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
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    parentId: null,
    assignees: ["b", "a"],
    tags: ["ui", "bug"],
    milestones: ["v2", "v1"],
    start: "2026-12-01",
    due: "2026-12-20",
    closedAt: null,
    url: `https://github.com/o/r/issues/${id}`,
    updatedAt: "2026-12-10T00:00:00Z",
    refs: ["github:github.com/o/r#2", "backlog-key:PROJ-1"],
    commentRefs: ["gitlab:gitlab.com/g/p!3"],
    review: null,
    ...over,
  };
}

function entry(tasks: Task[], over: Partial<SourceCache> = {}): SourceCache {
  return {
    fetchedAt: "2026-12-10T00:00:00Z",
    complete: true,
    tasks,
    commentsSince: "2026-12-09T00:00:00Z",
    refetch: null,
    ...over,
  };
}

const A = "github:github.com/o/r";
const B = "backlog:b.example/PROJ";

function cacheOf(sources: Record<string, SourceCache>): CacheFile {
  return { version: 5, sources };
}

describe("0002 の控えのテーブル", () => {
  it("7つのテーブルができ、トークンの値の列がない", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as { name: string }[];
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        "refetch_progress",
        "source_cache",
        "task_assignees",
        "task_milestones",
        "task_refs",
        "task_tags",
        "tasks",
      ]),
    );
    const cacheTables = ["source_cache", "tasks", "task_tags", "task_assignees", "task_milestones"];
    for (const name of [...cacheTables, "task_refs", "refetch_progress"]) {
      const columns = db.prepare(`PRAGMA table_info(${name})`).all() as { name: string }[];
      expect(columns.some((c) => /token|secret|body|comment_text/i.test(c.name))).toBe(false);
    }
  });
});

describe("控えの保存と読み戻し(docs/データ構造.md「控え(SQLite)」)", () => {
  it("一度も保存していなければ、取得元はない", () => {
    expect(readCache(db)).toEqual(cacheOf({}));
  });

  it("保存して読み戻すと同じ。担当者の並び、参照とコメントの参照、review を含む", () => {
    const cache = cacheOf({
      [A]: entry([
        task("1"),
        task("2", {
          kind: "pull_request",
          start: null,
          due: null,
          assignees: [],
          tags: [],
          milestones: [],
          refs: [],
          commentRefs: [],
          review: { approval: "approved", ci: null, conflict: false },
        }),
        task("3", { closed: true, closedAt: "2026-12-05" }),
      ]),
      [B]: entry([task("9", { service: "backlog" })], { complete: false, commentsSince: null }),
    });
    expect(saveCacheSources(db, cache, [A, B], new Set([A, B]))).toEqual({ failed: [] });
    expect(readCache(db)).toEqual(cache);
  });

  it("親課題の id を保存して読み戻す。親が控えにない課題も保存する", () => {
    const id = (n: number) => `github:github.com/o/r#${String(n)}`;
    const cache = cacheOf({
      [A]: entry([
        task(id(1)),
        task(id(2), { parentId: id(1) }),
        task(id(3), { parentId: id(99) }),
      ]),
    });
    saveCacheSources(db, cache, [A], new Set([A]));
    expect(readCache(db).sources[A]?.tasks.map((t) => t.parentId)).toEqual([null, id(1), id(99)]);
  });

  describe("読み取りで確かめる parent_id", () => {
    const one = "github:github.com/o/r#1";
    const two = "github:github.com/o/r#2";
    function seedPair(): void {
      saveCacheSources(db, cacheOf({ [A]: entry([task(one), task(two)]) }), [A], new Set([A]));
    }
    const set = (parent: string, id: string) =>
      db.prepare("UPDATE tasks SET parent_id = ? WHERE id = ?").run(parent, id);
    const parents = () => readCache(db).sources[A]?.tasks.map((t) => t.parentId);

    it("別の取得元、自分自身、空の値を指す parent_id は、行を残して null にする", () => {
      seedPair();
      set("backlog:b.example/PROJ-1", one);
      set(two, two);
      expect(parents()).toEqual([null, null]);
      set("", one);
      expect(parents()).toEqual([null, null]);
      set(two, one);
      expect(parents()).toEqual([two, null]);
    });

    it("PR と MR の parent_id は読まない", () => {
      seedPair();
      db.prepare("UPDATE tasks SET kind = 'pull_request', parent_id = ? WHERE id = ?").run(
        one,
        two,
      );
      expect(parents()).toEqual([null, null]);
    });
  });

  it("全部取り直しの続きと、seenIds の印を読み戻せる", () => {
    const refetch = {
      startedAt: "2026-12-01T00:00:00Z",
      next: "3",
      stream: "merge_requests" as const,
      seenIds: ["2"],
    };
    const cache = cacheOf({ [A]: entry([task("1"), task("2")], { refetch }) });
    saveCacheSources(db, cache, [A], new Set([A]));
    expect(readCache(db).sources[A]?.refetch).toEqual(refetch);
    const marks = db.prepare("SELECT id, seen_in_refetch FROM tasks ORDER BY id").all();
    expect(marks).toEqual([
      { id: "1", seen_in_refetch: 0 },
      { id: "2", seen_in_refetch: 1 },
    ]);
  });

  it("指した取得元だけを入れ直し、ほかの取得元は変えない", () => {
    saveCacheSources(
      db,
      cacheOf({ [A]: entry([task("1")]), [B]: entry([task("9")]) }),
      [A, B],
      new Set([A, B]),
    );
    saveCacheSources(db, cacheOf({ [A]: entry([task("5")]) }), [A], new Set([A, B]));
    const read = readCache(db);
    expect(read.sources[A]?.tasks.map((t) => t.id)).toEqual(["5"]);
    expect(read.sources[B]?.tasks.map((t) => t.id)).toEqual(["9"]);
  });

  it("途中で失敗した取得元は前のまま残り、ほかの取得元は書かれる", () => {
    saveCacheSources(db, cacheOf({ [A]: entry([task("1")]) }), [A], new Set([A, B]));
    const broken = task("2", { title: null as unknown as string });
    const result = saveCacheSources(
      db,
      cacheOf({ [A]: entry([task("3"), broken]), [B]: entry([task("9")]) }),
      [A, B],
      new Set([A, B]),
    );
    expect(result).toEqual({ failed: [A] });
    const read = readCache(db);
    expect(read.sources[A]?.tasks.map((t) => t.id)).toEqual(["1"]);
    expect(read.sources[B]?.tasks.map((t) => t.id)).toEqual(["9"]);
  });

  it("どの案件も使っていない取得元は消え、タスクと参照も外部キーで消える", () => {
    saveCacheSources(
      db,
      cacheOf({ [A]: entry([task("1")]), [B]: entry([task("9")]) }),
      [A, B],
      new Set([A, B]),
    );
    saveCacheSources(db, cacheOf({ [A]: entry([task("1")]) }), [A], new Set([A]));
    expect(Object.keys(readCache(db).sources)).toEqual([A]);
    const left = db.prepare("SELECT COUNT(*) AS n FROM task_refs WHERE cache_key = ?").get(B);
    expect(left).toEqual({ n: 0 });
    const assignees = db
      .prepare("SELECT COUNT(*) AS n FROM task_assignees WHERE cache_key = ?")
      .get(B);
    expect(assignees).toEqual({ n: 0 });
  });

  it("タグとマイルストーンを書き、マイルストーンは並びのまま読み戻す", () => {
    saveCacheSources(db, cacheOf({ [A]: entry([task("1")]) }), [A], new Set([A]));
    expect(db.prepare("SELECT COUNT(*) AS n FROM task_tags").get()).toEqual({ n: 2 });
    expect(readCache(db).sources[A]?.tasks[0]?.milestones).toEqual(["v2", "v1"]);
  });
});

describe("控えを読むときの形の検査(docs/データ構造.md)", () => {
  function seed(): void {
    saveCacheSources(
      db,
      cacheOf({ [A]: entry([task("1")]), [B]: entry([task("9")]) }),
      [A, B],
      new Set([A, B]),
    );
  }

  it("kind が3つの値以外のタスクがある取得元は、空から始める", () => {
    seed();
    db.prepare("UPDATE tasks SET kind = 'epic' WHERE cache_key = ?").run(A);
    expect(Object.keys(readCache(db).sources)).toEqual([B]);
  });

  it("stream か next が外れた全部取り直しの続きのある取得元は、空から始める", () => {
    seed();
    db.prepare("INSERT INTO refetch_progress VALUES (?, 't', '0', 'issues')").run(A);
    db.prepare("INSERT INTO refetch_progress VALUES (?, 't', '2', 'pages')").run(B);
    expect(readCache(db).sources).toEqual({});
  });

  it("review の外れた値は、3列とも null にして、行は残す", () => {
    seed();
    db.prepare(
      "UPDATE tasks SET review_approval = 'maybe', review_ci = 'success' WHERE cache_key = ?",
    ).run(A);
    expect(readCache(db).sources[A]?.tasks[0]?.review).toBeNull();
  });

  it("参照の形でない参照と、空の担当者は使わない", () => {
    seed();
    db.prepare("INSERT INTO task_refs VALUES (?, '1', 'not a ref', 0)").run(A);
    db.prepare("INSERT INTO task_assignees VALUES (?, '1', 9, '')").run(A);
    const read = readCache(db).sources[A]?.tasks[0];
    expect(read?.refs).toEqual(["github:github.com/o/r#2", "backlog-key:PROJ-1"]);
    expect(read?.assignees).toEqual(["b", "a"]);
  });
});

describe("lastFetchedAt", () => {
  it("一度も取っていなければ 0、取っていれば最後の時刻のミリ秒", () => {
    expect(lastFetchedAt(db)).toBe(0);
    saveCacheSources(
      db,
      cacheOf({
        [A]: entry([], { fetchedAt: "2026-12-01T00:00:00Z" }),
        [B]: entry([], { fetchedAt: "2026-12-05T00:00:00Z" }),
      }),
      [A, B],
      new Set([A, B]),
    );
    expect(lastFetchedAt(db)).toBe(Date.parse("2026-12-05T00:00:00Z"));
  });

  it("読めない時刻なら 0", () => {
    saveCacheSources(db, cacheOf({ [A]: entry([], { fetchedAt: "壊れた" }) }), [A], new Set([A]));
    expect(lastFetchedAt(db)).toBe(0);
  });
});
