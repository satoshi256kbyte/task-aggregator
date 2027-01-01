import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSettings } from "../../../src/config/settings-api";
import type { SettingsDocument } from "../../../src/core/messages";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import { readSettings } from "../../../src/db/settings-read";
import { saveSettings } from "../../../src/db/settings-write";

// 上限いっぱいの設定(各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字)は保存でき、超えたら断る(FR-016)。
// 時間は測らない(時間の目標は置かない。plan の Performance Goals)
const at = (i: number) => String(i).padStart(4, "0");

function full(): SettingsDocument {
  return {
    projects: Array.from({ length: 1000 }, (_, i) => ({
      name: `案件${at(i)}`,
      sources:
        i === 0
          ? Array.from({ length: 1000 }, (_, j) => `https://github.com/o/r${at(j)}`)
          : [`https://github.com/o/p${at(i)}`],
    })),
    credentials: Array.from({ length: 1000 }, (_, i) => ({
      urlPrefix: `https://github.com/c${at(i)}/`,
      tokenEnv: `TOKEN_${at(i)}`,
    })),
    members: Array.from({ length: 1000 }, (_, i) => ({
      name: `人${at(i)}`,
      accounts:
        i === 0
          ? Array.from({ length: 1000 }, (_, j) => `a${at(j)}`)
          : [`m${at(i)}`, "x".repeat(4096)],
    })),
    milestoneGroups: Array.from({ length: 1000 }, (_, i) => ({
      name: `組${at(i)}`,
      milestones:
        i === 0
          ? Array.from({ length: 1000 }, (_, j) => `a${at(j)}`)
          : [`m${at(i)}`, `${"x".repeat(4090)}${at(i)}`],
    })),
  };
}

describe("上限いっぱいの設定", () => {
  it("検査を通り、保存でき、読み戻せる", () => {
    const dir = mkdtempSync(join(tmpdir(), "tmt-limits-"));
    const db = openDatabase(join(dir, "app.db"));
    migrate(db, loadMigrations());
    try {
      const checked = checkSettings(full());
      expect(checked.ok).toBe(true);
      if (checked.ok) expect(saveSettings(db, checked.value, 0)).toEqual({ ok: true, revision: 1 });
      expect(readSettings(db).settings.projects).toHaveLength(1000);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    [
      "案件が1,001行",
      (s: SettingsDocument) => ({
        ...s,
        projects: [...s.projects, { name: "超", sources: ["https://github.com/o/x"] }],
      }),
    ],
    [
      "表記が1,001個",
      (s: SettingsDocument) => ({
        ...s,
        members: [
          { name: "人", accounts: Array.from({ length: 1001 }, (_, j) => `a${String(j)}`) },
        ],
      }),
    ],
    [
      "文字列が4,097文字",
      (s: SettingsDocument) => ({ ...s, members: [{ name: "人", accounts: ["x".repeat(4097)] }] }),
    ],
  ])("%s は断る", (_name, change) => {
    expect(checkSettings(change(full()))).toEqual({
      ok: false,
      errors: [{ path: "", code: "shape" }],
    });
  });
});
