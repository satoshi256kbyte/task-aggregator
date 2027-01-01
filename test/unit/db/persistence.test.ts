import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import { readSettings } from "../../../src/db/settings-read";
import { saveSettings } from "../../../src/db/settings-write";
import { withIds } from "../../helpers/project-ids";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-persist-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const doc = {
  projects: [{ name: "残る案件", sources: ["https://github.com/org/repo"] }],
  credentials: [],
  members: [{ name: "山田", accounts: ["a"] }],
  milestoneGroups: [{ name: "v1", milestones: ["a", "b"] }],
};

describe("設定の永続化", () => {
  it("閉じて開き直しても、同じ設定が読み戻せる(コンテナを作り直して同じボリュームをつないだ場合)", () => {
    const first = openDatabase(join(dir, "app.db"));
    migrate(first, loadMigrations());
    saveSettings(first, doc, 0);
    first.close();

    const second = openDatabase(join(dir, "app.db"));
    expect(migrate(second, loadMigrations())).toEqual({ ok: true, applied: [] });
    expect(readSettings(second).settings).toEqual({ revision: 1, ...withIds(doc) });
    second.close();
  });

  it("空のフォルダーで初めて起動すると、app.db ができて、空の設定になる", () => {
    expect(existsSync(join(dir, "app.db"))).toBe(false);
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations());
    expect(existsSync(join(dir, "app.db"))).toBe(true);
    expect(readSettings(db).settings).toEqual({
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    });
    db.close();
  });
});
