import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Keyword } from "../../../src/core/search";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import {
  deleteSavedSearch,
  insertSavedSearch,
  readSavedSearches,
} from "../../../src/db/saved-searches";
import type { Db } from "../../../src/db/open";

let db: Db;
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-saved-searches-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
  db.prepare("INSERT INTO projects (id, position, name) VALUES (1, 0, '案件A')").run();
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const keywords: Keyword[] = [{ kind: "tag", value: "重要" }];

describe("saved_searches", () => {
  it("案件ごとに作成順で保存して読み戻す", () => {
    insertSavedSearch(db, 1, "先に作成", []);
    insertSavedSearch(db, 1, "あとで作成", keywords);
    expect(readSavedSearches(db, 1)).toMatchObject([
      { projectId: 1, position: 0, name: "先に作成", keywords: [] },
      { projectId: 1, position: 1, name: "あとで作成", keywords },
    ]);
  });

  it("名前の重複を大文字小文字を区別せず断る", () => {
    insertSavedSearch(db, 1, "Bug", keywords);
    expect(() => insertSavedSearch(db, 1, "bug", keywords)).toThrow();
  });

  it("削除した条件を返す", () => {
    const saved = insertSavedSearch(db, 1, "消す条件", keywords);
    expect(deleteSavedSearch(db, saved.id, 1)).toEqual(saved);
    expect(readSavedSearches(db, 1)).toEqual([]);
  });
});
