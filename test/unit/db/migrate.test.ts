import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMigrations, migrate, rebuiltCache } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-migrate-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const tables = (db: ReturnType<typeof openDatabase>): string[] =>
  (
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[]
  )
    .map((r) => r.name)
    .sort();

/** 仕組みを確かめるときは、0001 だけを使う。あとのマイグレーションが増えても、確かめる中身を変えないため */
const initial = () => loadMigrations().slice(0, 1);
const latest = () => Math.max(...loadMigrations().map((m) => m.version));

describe("migrate", () => {
  it("同梱のマイグレーションは、0001 から番号の抜けなく並ぶ", () => {
    const versions = loadMigrations().map((m) => m.version);
    expect(versions).toEqual(versions.map((_, i) => i + 1));
    const db = openDatabase(join(dir, "app.db"));
    expect(migrate(db, loadMigrations())).toEqual({ ok: true, applied: versions });
    db.close();
  });

  it("空の DB に 0001 を当て、schema_migrations に記録する", () => {
    const db = openDatabase(join(dir, "app.db"));
    const result = migrate(db, initial());
    expect(result).toEqual({ ok: true, applied: [1] });
    expect(tables(db)).toEqual(
      [
        "credentials",
        "member_accounts",
        "members",
        "project_sources",
        "projects",
        "schema_migrations",
        "settings_meta",
      ].sort(),
    );
    expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
    expect(db.prepare("SELECT revision FROM settings_meta WHERE id = 1").get()).toEqual({
      revision: 0,
    });
    db.close();
  });

  it("もう一度当てても、何も変わらない", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations());
    expect(migrate(db, loadMigrations())).toEqual({ ok: true, applied: [] });
    expect(db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get()).toEqual({
      n: loadMigrations().length,
    });
    db.close();
  });

  it("トークンの値を入れる列を持たない", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations());
    for (const table of tables(db)) {
      const columns = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
        (c) => c.name,
      );
      expect(columns.filter((c) => /token(?!_env)|secret|password|api_key/i.test(c))).toEqual([]);
    }
    db.close();
  });

  it("古い版の DB は、足りない分だけ上がり、中身は変わらない", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations().slice(0, 1));
    db.prepare("INSERT INTO projects (id, position, name) VALUES (1, 0, '残る案件')").run();
    const next = { version: 2, name: "extra", sql: "CREATE TABLE extra (id INTEGER PRIMARY KEY);" };
    expect(migrate(db, [...initial(), next])).toEqual({ ok: true, applied: [2] });
    expect(db.prepare("SELECT name FROM projects").all()).toEqual([{ name: "残る案件" }]);
    db.close();
  });

  it("アプリより新しい版の DB は、何も書かずに断り、ファイルは1バイトも変わらない", () => {
    const path = join(dir, "app.db");
    const first = openDatabase(path);
    migrate(first, loadMigrations());
    first.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (99, 'x')").run();
    first.close();
    const before = readFileSync(path);

    const db = openDatabase(path);
    expect(migrate(db, loadMigrations())).toEqual({
      ok: false,
      reason: "newer-schema",
      dbVersion: 99,
      appVersion: latest(),
    });
    db.close();
    expect(readFileSync(path).equals(before)).toBe(true);
  });

  it("途中で失敗したマイグレーションは、何も残さず、前のものは残る", () => {
    const db = openDatabase(join(dir, "app.db"));
    const bad = {
      version: 2,
      name: "bad",
      sql: "CREATE TABLE half (id INTEGER); INSERT INTO no_such_table VALUES (1);",
    };
    expect(() => migrate(db, [...initial(), bad])).toThrow();
    expect(tables(db)).not.toContain("half");
    expect(db.prepare("SELECT version FROM schema_migrations").all()).toEqual([{ version: 1 }]);
    db.close();
  });
});

describe("0005 の親課題の列(docs/データ構造.md「マイグレーション」)", () => {
  it("0004 までの DB の控えを空にして tasks.parent_id を足し、設定は残し、控えを作り直したと返す", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations().slice(0, 4));
    db.prepare("INSERT INTO projects (id, position, name) VALUES (1, 0, '残る案件')").run();
    db.prepare("INSERT INTO source_cache VALUES ('k', '2026-12-01T00:00:00Z', 1, NULL)").run();
    const result = migrate(db, loadMigrations());
    expect(result).toMatchObject({ ok: true, applied: [5, 6, 7] });
    expect(rebuiltCache(result)).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM source_cache").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT name FROM projects").all()).toEqual([{ name: "残る案件" }]);
    const columns = (db.prepare("PRAGMA table_info(tasks)").all() as { name: string }[]).map(
      (c) => c.name,
    );
    expect(columns).toContain("parent_id");
    db.close();
  });

  it("保存した検索条件は消えない", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations().slice(0, 4));
    db.prepare("INSERT INTO projects (id, position, name) VALUES (1, 0, '案件')").run();
    db.prepare(
      "INSERT INTO saved_searches (id, project_id, position, name, keywords) VALUES (1, 1, 0, '条件', '[]')",
    ).run();
    migrate(db, loadMigrations());
    expect(db.prepare("SELECT name FROM saved_searches").all()).toEqual([{ name: "条件" }]);
    db.close();
  });
});

describe("0003 の控えの作り直し(docs/データ構造.md「マイグレーション」)", () => {
  it("0002 までの DB の控えを空にし、設定は残し、控えを作り直したと返す", () => {
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations().slice(0, 2));
    db.prepare("INSERT INTO projects (id, position, name) VALUES (1, 0, '残る案件')").run();
    db.prepare("INSERT INTO source_cache VALUES ('k', '2026-12-01T00:00:00Z', 1, NULL)").run();
    const result = migrate(db, loadMigrations());
    expect(rebuiltCache(result)).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM source_cache").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT name FROM projects").all()).toEqual([{ name: "残る案件" }]);
    db.close();
  });

  it("新しい DB では、取り直す控えがないので、作り直したと返さない。もう一度起動したときも返さない", () => {
    const db = openDatabase(join(dir, "app.db"));
    expect(rebuiltCache(migrate(db, loadMigrations()))).toBe(false);
    expect(rebuiltCache(migrate(db, loadMigrations()))).toBe(false);
    db.close();
  });

  it("断った起動は、作り直していない", () => {
    expect(rebuiltCache({ ok: false, reason: "newer-schema", dbVersion: 9, appVersion: 3 })).toBe(
      false,
    );
  });
});
