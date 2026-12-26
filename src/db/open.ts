import Database from "better-sqlite3";

export type Db = Database.Database;

/**
 * DB を開く。フォルダーは作らない。書けないときは、better-sqlite3 の例外のまま呼び出し側へ渡す。
 * PRAGMA は docs/データ構造.md「マイグレーション」のとおり。
 */
export function openDatabase(path: string): Db {
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  return db;
}
