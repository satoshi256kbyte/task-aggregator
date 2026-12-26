import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { loadMigrations, migrate } from "../../src/db/migrate";
import type { Migration } from "../../src/db/migrate";
import { openDatabase } from "../../src/db/open";
import type { Db } from "../../src/db/open";

// 同梱のマイグレーションのあとに続く版で足す。同梱のものが増えても、番号が重ならないため
const bundled = loadMigrations();
const next = Math.max(...bundled.map((m) => m.version)) + 1;
const extras: Migration[] = [
  { version: next, name: "a", sql: "CREATE TABLE a (id INTEGER PRIMARY KEY, v TEXT);" },
  { version: next + 1, name: "b", sql: "ALTER TABLE a ADD COLUMN w TEXT;" },
  { version: next + 2, name: "c", sql: "CREATE INDEX a_v ON a (v);" },
];
const all = [...bundled, ...extras];

const schema = (db: Db): unknown =>
  db
    .prepare(
      "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all();

function withDb<T>(run: (db: Db) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "tmt-mig-"));
  const db = openDatabase(join(dir, "app.db"));
  try {
    return run(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test.prop([fc.integer({ min: 0, max: all.length })], { numRuns: 20 })(
  "新しい DB と、途中の版から順に上げた DB は、同じスキーマになる",
  (cut) => {
    const fresh = withDb((db) => {
      migrate(db, all);
      return schema(db);
    });
    const stepped = withDb((db) => {
      migrate(db, all.slice(0, cut));
      migrate(db, all);
      return schema(db);
    });
    expect(stepped).toEqual(fresh);
  },
);

test.prop([fc.integer({ min: 1, max: 4 })], { numRuns: 10 })(
  "適用済みの DB に、同じマイグレーションをもう一度当てても、DB は変わらない",
  (times) => {
    withDb((db) => {
      migrate(db, all);
      const before = schema(db);
      const versions = db.prepare("SELECT version FROM schema_migrations ORDER BY version").all();
      for (let i = 0; i < times; i += 1)
        expect(migrate(db, all)).toEqual({ ok: true, applied: [] });
      expect(schema(db)).toEqual(before);
      expect(db.prepare("SELECT version FROM schema_migrations ORDER BY version").all()).toEqual(
        versions,
      );
    });
  },
);
