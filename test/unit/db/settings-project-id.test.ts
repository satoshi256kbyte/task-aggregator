import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ApiProject, SettingsDocument } from "../../../src/core/messages";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";
import { insertSavedSearch, readSavedSearches } from "../../../src/db/saved-searches";
import { readSettings } from "../../../src/db/settings-read";
import { saveSettings } from "../../../src/db/settings-write";

let dir: string;
let db: Db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-settings-id-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const doc = (projects: ApiProject[]): SettingsDocument => ({
  projects,
  credentials: [],
  members: [],
  milestoneGroups: [],
});
const A: ApiProject = { name: "案件A", sources: ["https://github.com/org/a"] };
const B: ApiProject = { name: "案件B", key: "B", sources: ["https://github.com/org/b"] };

/** 2案件を保存し、読み戻した行(id つき)を返す */
function seed(): { revision: number; projects: ApiProject[] } {
  saveSettings(db, doc([A, B]), 0);
  const { settings } = readSettings(db);
  return { revision: settings.revision, projects: settings.projects };
}

describe("設定の保存と案件の id", () => {
  it("読むと、案件の行が id を持つ", () => {
    const { projects } = seed();
    expect(projects.map((p) => p.id)).toEqual([1, 2]);
  });

  it("id のある行のまま保存しても、保存した検索条件が残る(並び替え、名前とキーの変更、取得元の変更を含む)", () => {
    const { revision, projects } = seed();
    const [a, b] = projects as [ApiProject, ApiProject];
    insertSavedSearch(db, a.id as number, "Aの条件", "any", [{ kind: "tag", value: "重要" }]);
    insertSavedSearch(db, b.id as number, "Bの条件", "all", []);

    const next = saveSettings(
      db,
      doc([
        { ...b, name: "案件B改", sources: [...b.sources, "https://gitlab.com/g/p"] },
        { ...a, key: "A" },
      ]),
      revision,
    );
    expect(next).toEqual({ ok: true, revision: revision + 1 });

    expect(readSavedSearches(db, a.id as number).map((s) => s.name)).toEqual(["Aの条件"]);
    expect(readSavedSearches(db, b.id as number).map((s) => s.name)).toEqual(["Bの条件"]);
    const after = readSettings(db).settings.projects;
    expect(after.map((p) => [p.id, p.name, p.key])).toEqual([
      [b.id, "案件B改", "B"],
      [a.id, "案件A", "A"],
    ]);
    expect(after[0]?.sources).toHaveLength(2);
  });

  it("設定の画面と同じく、保存条件を持つ案件の行がそのまま保存されても、保存条件は消えない", () => {
    const { revision, projects } = seed();
    insertSavedSearch(db, 1, "残る条件", "any", []);
    saveSettings(db, doc(projects), revision);
    expect(readSavedSearches(db, 1).map((s) => s.name)).toEqual(["残る条件"]);
  });

  it("保存に現れない id の案件だけを消し、その保存条件も消える。ほかの案件の保存条件は残る", () => {
    const { revision, projects } = seed();
    insertSavedSearch(db, 1, "Aの条件", "any", []);
    insertSavedSearch(db, 2, "Bの条件", "any", []);
    saveSettings(db, doc([projects[1] as ApiProject]), revision);
    expect(readSavedSearches(db, 1)).toEqual([]);
    expect(readSavedSearches(db, 2).map((s) => s.name)).toEqual(["Bの条件"]);
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM project_sources WHERE project_id = 1").get(),
    ).toEqual({ n: 0 });
  });

  it("id のない行は新しい案件になり、並びの最後に入る。既存の案件の id は変わらない", () => {
    const { revision, projects } = seed();
    saveSettings(
      db,
      doc([...projects, { name: "案件C", sources: ["https://github.com/org/c"] }]),
      revision,
    );
    const after = readSettings(db).settings.projects;
    expect(after.map((p) => p.name)).toEqual(["案件A", "案件B", "案件C"]);
    expect(after.slice(0, 2).map((p) => p.id)).toEqual([1, 2]);
    expect(after[2]?.id).toBe(3);
  });

  it("id のない行だけで保存すると、前の案件は消える(id を持たない呼び出しの、これまでの動き)", () => {
    const { revision } = seed();
    insertSavedSearch(db, 1, "消える条件", "any", []);
    saveSettings(db, doc([A]), revision);
    expect(readSavedSearches(db, 1)).toEqual([]);
    expect(readSettings(db).settings.projects).toHaveLength(1);
  });

  it("存在しない id は、何も書かずに、何行目かを返す", () => {
    const { revision, projects } = seed();
    const before = readSettings(db).settings;
    expect(saveSettings(db, doc([projects[0] as ApiProject, { ...B, id: 99 }]), revision)).toEqual({
      ok: false,
      reason: "unknown-project",
      index: 1,
    });
    expect(readSettings(db).settings).toEqual(before);
  });

  it("案件の取得元の入れ直しは、案件の行を消さない", () => {
    const { revision, projects } = seed();
    insertSavedSearch(db, 1, "条件", "any", []);
    saveSettings(
      db,
      doc([
        { ...(projects[0] as ApiProject), sources: ["https://github.com/org/new"] },
        projects[1] as ApiProject,
      ]),
      revision,
    );
    expect(readSavedSearches(db, 1)).toHaveLength(1);
    expect(readSettings(db).settings.projects[0]?.sources).toEqual(["https://github.com/org/new"]);
  });
});
