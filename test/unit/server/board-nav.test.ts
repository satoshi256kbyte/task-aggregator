import { afterEach, beforeEach, expect, it } from "vitest";
import { insertSavedSearch } from "../../../src/db/saved-searches";
import { saveSettings } from "../../../src/db/settings-write";
import { buildNav, emptySyncMemory } from "../../../src/server/board";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../../../src/db/open";

let db: Db;
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-board-nav-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
  saveSettings(
    db,
    {
      projects: [{ name: "案件A", sources: ["https://github.com/org/repo"] }],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
  insertSavedSearch(db, 1, "条件", "any", [{ kind: "tag", value: "重要" }]);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

it("ナビゲーションへ保存条件を作成順で含める", () => {
  const nav = buildNav(db, emptySyncMemory());
  const saved = nav.projects[0]?.savedSearches ?? [];
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    name: "条件",
    match: "any",
    keywords: [{ kind: "tag", value: "重要" }],
  });
  expect(typeof saved[0]?.id).toBe("number");
});
