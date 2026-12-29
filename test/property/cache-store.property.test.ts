import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fc, test } from "@fast-check/vitest";
import { afterAll, beforeAll, describe, expect } from "vitest";
import type { CacheFile, SourceCache, Task } from "../../src/core/types";
import { readCache } from "../../src/db/cache-read";
import { saveCacheSources } from "../../src/db/cache-write";
import { loadMigrations, migrate } from "../../src/db/migrate";
import { openDatabase } from "../../src/db/open";
import type { Db } from "../../src/db/open";
import { refArb, reviewArb, taskArb } from "../helpers/arbitraries";

let dir: string;
let db: Db;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-cache-prop-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

/** 控えに入る形のタスク。参照は重ならず、開いている PR と MR だけが review を持つ */
const storedTaskArb: fc.Arbitrary<Task> = fc
  .record({
    base: taskArb,
    refs: fc.uniqueArray(refArb, { maxLength: 5 }),
    commentRefs: fc.uniqueArray(refArb, { maxLength: 5 }),
    review: fc.option(reviewArb, { nil: null }),
  })
  .map(({ base, refs, commentRefs, review }) => ({ ...base, refs, commentRefs, review }));

const KEYS = ["github:github.com/o/r", "backlog:b.example/P", "K@gitlab:gitlab.com/g/p"];

const sourceArb: fc.Arbitrary<SourceCache> = fc
  .record({
    tasks: fc.uniqueArray(storedTaskArb, { selector: (t) => t.id, maxLength: 8 }),
    fetchedAt: fc.constantFrom("2026-12-01T00:00:00Z", "2026-12-10T05:00:00Z"),
    complete: fc.boolean(),
    commentsSince: fc.option(fc.constant("2026-12-01T00:00:00Z"), { nil: null }),
    refetch: fc.option(
      fc.record({
        next: fc.integer({ min: 1, max: 99 }).map(String),
        stream: fc.constantFrom("issues" as const, "merge_requests" as const),
        mark: fc.array(fc.boolean(), { maxLength: 8 }),
      }),
      { nil: null },
    ),
  })
  .map(({ tasks, refetch, ...rest }) => ({
    ...rest,
    tasks,
    refetch:
      refetch === null
        ? null
        : {
            startedAt: "2026-12-01T00:00:00Z",
            next: refetch.next,
            stream: refetch.stream,
            // 読むときは、タスクの並びの順で印から作るので、同じ順にしておく
            seenIds: tasks.filter((_, i) => refetch.mark[i] === true).map((t) => t.id),
          },
  }));

const cacheArb: fc.Arbitrary<CacheFile> = fc
  .uniqueArray(fc.tuple(fc.constantFrom(...KEYS), sourceArb), {
    selector: ([key]) => key,
    minLength: 1,
    maxLength: 3,
  })
  .map((entries) => ({ version: 5, sources: Object.fromEntries(entries) }));

describe("控えの保存(docs/品質.md「控えの保存」)", () => {
  test.prop([cacheArb])("どんな控えでも、保存して読み戻すと同じ", (cache) => {
    const keys = Object.keys(cache.sources);
    saveCacheSources(db, cache, keys, new Set(keys));
    expect(readCache(db)).toEqual(cache);
  });

  test.prop([cacheArb])("同じ保存を2回しても同じ", (cache) => {
    const keys = Object.keys(cache.sources);
    saveCacheSources(db, cache, keys, new Set(keys));
    const once = readCache(db);
    saveCacheSources(db, cache, keys, new Set(keys));
    expect(readCache(db)).toEqual(once);
  });
});

describe("親課題の保存(docs/データ構造.md「課題の親子関係」)", () => {
  const KEY = "github:github.com/o/r";
  const idOf = (n: number) => `${KEY}#${String(n)}`;
  const parentsArb = fc.array(fc.option(fc.integer({ min: 1, max: 12 }), { nil: null }), {
    minLength: 1,
    maxLength: 12,
  });

  /** 親は同じ取得元の別の課題の番号か null。親が控えにない番号も入れる */
  const treeOf = (parents: readonly (number | null)[], base: Task): CacheFile => ({
    version: 5,
    sources: {
      [KEY]: {
        fetchedAt: "2026-12-01T00:00:00Z",
        complete: true,
        commentsSince: null,
        refetch: null,
        tasks: parents.map((parent, index) => ({
          ...base,
          id: idOf(index + 1),
          kind: "issue",
          closed: false,
          closedAt: null,
          review: null,
          refs: [],
          commentRefs: [],
          parentId: parent === null || parent === index + 1 ? null : idOf(parent),
        })),
      },
    },
  });

  test.prop([parentsArb, taskArb])(
    "親が控えにあってもなくても、親の id は保存して読み戻すと同じ",
    (parents, base) => {
      const cache = treeOf(parents, base);
      saveCacheSources(db, cache, [KEY], new Set([KEY]));
      expect(readCache(db)).toEqual(cache);
    },
  );

  test.prop([parentsArb, taskArb])(
    "parent_id の列には、親の id か NULL だけが入る(本文やトークンは入らない)",
    (parents, base) => {
      const cache = treeOf(parents, base);
      saveCacheSources(db, cache, [KEY], new Set([KEY]));
      const rows = db.prepare("SELECT parent_id FROM tasks WHERE cache_key = ?").all(KEY) as {
        parent_id: string | null;
      }[];
      const ids = new Set(cache.sources[KEY]?.tasks.map((t) => t.parentId));
      for (const row of rows) expect(ids.has(row.parent_id)).toBe(true);
    },
  );
});
