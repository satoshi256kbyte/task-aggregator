import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SettingsDocument } from "../../../src/core/messages";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";
import { readSettings } from "../../../src/db/settings-read";
import { saveSettings } from "../../../src/db/settings-write";
import { withIds } from "../../helpers/project-ids";

let dir: string;
let db: Db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-settings-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const sample: SettingsDocument = {
  projects: [
    {
      name: "案件B",
      key: "B",
      sources: [
        "https://github.com/org/api",
        { url: "https://example.backlog.com/projects/P", csv: "/csv/p.csv" },
      ],
    },
    { name: "案件A", sources: ["https://gitlab.com/g/p"] },
  ],
  credentials: [
    { urlPrefix: "https://github.com/client/", tokenEnv: "GITHUB_TOKEN_C" },
    { urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GITLAB_TOKEN_X" },
  ],
  members: [
    { name: "山田", accounts: ["b", "a"] },
    { name: "佐藤", accounts: ["s"] },
  ],
  milestoneGroups: [
    { name: "v1.2", milestones: ["v1.2 リリース", "v1.2", "release-1.2"] },
    { name: "v2", milestones: ["v2.0", "release-2"] },
  ],
};

describe("設定の読み書き", () => {
  it("空の DB を読むと、revision 0 の空の設定", () => {
    expect(readSettings(db)).toEqual({
      settings: { revision: 0, projects: [], credentials: [], members: [], milestoneGroups: [] },
      issues: [],
    });
  });

  it("保存すると、順番を保って読み戻せ、revision が 1 増える", () => {
    expect(saveSettings(db, sample, 0)).toEqual({ ok: true, revision: 1 });
    expect(readSettings(db)).toEqual({ settings: { revision: 1, ...withIds(sample) }, issues: [] });
  });

  it("保存は、前の中身を入れ直す", () => {
    saveSettings(db, sample, 0);
    saveSettings(db, { projects: [], credentials: [], members: [], milestoneGroups: [] }, 1);
    expect(readSettings(db).settings).toEqual({
      revision: 2,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    });
  });

  it("revision が違えば、何も書かずに、いまの revision を返す", () => {
    saveSettings(db, sample, 0);
    expect(
      saveSettings(db, { projects: [], credentials: [], members: [], milestoneGroups: [] }, 0),
    ).toEqual({
      ok: false,
      reason: "conflict",
      revision: 1,
    });
    expect(readSettings(db).settings).toEqual({ revision: 1, ...withIds(sample) });
  });

  it("途中で失敗したら、何も書かない", () => {
    saveSettings(db, sample, 0);
    const broken = {
      projects: [{ name: "壊れる", sources: [123 as unknown as string] }],
      credentials: [],
      members: [],
      milestoneGroups: [],
    };
    expect(() => saveSettings(db, broken, 1)).toThrow();
    expect(readSettings(db).settings).toEqual({ revision: 1, ...withIds(sample) });
  });

  it("DB を直接書き換えて名前が重なったとき、上を残し、場所だけを通知する", () => {
    saveSettings(db, sample, 0);
    db.prepare("INSERT INTO members (position, name) VALUES (2, '山田')").run();
    const id = (db.prepare("SELECT MAX(id) AS id FROM members").get() as { id: number }).id;
    db.prepare("INSERT INTO member_accounts (member_id, position, account) VALUES (?, 0, 'x')").run(
      id,
    );
    const result = readSettings(db);
    expect(result.settings.members.map((m) => m.name)).toEqual(["山田", "佐藤"]);
    expect(result.issues).toEqual(["members[2].name"]);
    expect(JSON.stringify(result.issues)).not.toContain("山田");
  });

  it("使えない行も、場所だけを通知する(形の違う URL)", () => {
    saveSettings(db, sample, 0);
    db.prepare(
      "UPDATE project_sources SET url = 'ftp://x/y' WHERE position = 0 AND project_id = (SELECT id FROM projects WHERE name = '案件A')",
    ).run();
    const result = readSettings(db);
    expect(result.settings.projects.map((p) => p.name)).toEqual(["案件B"]);
    expect(result.issues).toEqual(["projects[1].sources[0]"]);
  });
});
