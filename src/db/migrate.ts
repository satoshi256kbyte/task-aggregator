import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Db } from "./open";

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export type MigrateResult =
  | { ok: true; applied: number[] }
  /** DB の版がアプリより新しい。何も書いていない */
  | { ok: false; reason: "newer-schema"; dbVersion: number; appVersion: number };

const FILE_NAME = /^([0-9]{4})_([a-z0-9_-]+)\.sql$/;

/** 連番の SQL ファイルを、番号順に読む。実行時に読むので、ビルドで同じ場所へ写す */
export function loadMigrations(
  dir: string = fileURLToPath(new URL("./migrations/", import.meta.url)),
): Migration[] {
  const migrations: Migration[] = [];
  for (const file of readdirSync(dir)) {
    const match = FILE_NAME.exec(file);
    if (match === null) continue;
    migrations.push({
      version: Number(match[1]),
      name: match[2] ?? "",
      sql: readFileSync(`${dir}/${file}`, "utf8"),
    });
  }
  return migrations.sort((a, b) => a.version - b.version);
}

function currentVersion(db: Db): number {
  const exists = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
    .get();
  if (exists === undefined) return 0;
  const row = db.prepare("SELECT MAX(version) AS version FROM schema_migrations").get() as
    { version: number | null } | undefined;
  return row?.version ?? 0;
}

/**
 * 未適用のものだけを、1つずつトランザクションの中で順に当てる(前進だけ)。
 * DB の版がアプリより新しければ、何も書かずに断る。新しい版で書いた DB を、古いアプリが壊さないため。
 */
export function migrate(
  db: Db,
  migrations: readonly Migration[],
  now: () => Date = () => new Date(),
): MigrateResult {
  const appVersion = migrations.reduce((max, m) => Math.max(max, m.version), 0);
  const dbVersion = currentVersion(db);
  if (dbVersion > appVersion) return { ok: false, reason: "newer-schema", dbVersion, appVersion };

  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const applied: number[] = [];
  const record = db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)");
  for (const migration of migrations) {
    if (migration.version <= dbVersion) continue;
    db.transaction(() => {
      db.exec(migration.sql);
      record.run(migration.version, now().toISOString());
    }).immediate();
    applied.push(migration.version);
  }
  return { ok: true, applied };
}

/** 控えのテーブルを作り直すマイグレーションの版。設定は作り直さない(docs/データ構造.md「マイグレーション」) */
const CACHE_REBUILDS: ReadonlySet<number> = new Set([3, 5]);

/** この起動で当てたマイグレーションに、控えを作り直すものがあったか。あれば、画面で全部取り直すよう伝える */
export function rebuiltCache(result: MigrateResult): boolean {
  // 1 から当てた起動は新しい DB なので、取り直す控えがない。知らせると、初めての利用者を迷わせる
  if (!result.ok || result.applied.includes(1)) return false;
  return result.applied.some((version) => CACHE_REBUILDS.has(version));
}
