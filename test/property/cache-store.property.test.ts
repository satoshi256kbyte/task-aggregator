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
