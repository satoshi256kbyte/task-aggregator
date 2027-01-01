import { fc, test } from "@fast-check/vitest";
import { describe, expect } from "vitest";
import { parseSettings } from "../../src/config/settings";
import { usableSettings } from "../../src/config/settings-api";
import { draftFromSettings, draftToSettings, validateDraft } from "../../src/config/settings-draft";
import type { SettingsDocument } from "../../src/core/messages";
import type { SettingsDraft } from "../../src/core/settings-messages";

const urls = [
  "https://github.com/o/a",
  "https://github.com/o/b",
  "https://gitlab.com/g/p",
  "https://example.backlog.com/projects/P1",
  "https://git.example.com/g/p",
  "http://github.com/o/a",
  "https://u:p@github.com/o/a?token=SECRET",
  "not a url",
  "",
];
const prefixes = [
  "https://github.com/",
  "https://git.example.com/",
  "https://github.com",
  "https://github.com/o/?q=SECRET",
  "",
];
const sourceRow = fc.record({
  url: fc.constantFrom(...urls),
  startField: fc.constantFrom("", "開始"),
  dueField: fc.constantFrom("", "期限"),
  // CSV の場所。Backlog 以外の URL や、ユーザーの設定の相対パスも混ぜる
  csv: fc.constantFrom("", "/data/a.csv", "~/a.CSV", "rel/a.csv", "/data/SECRET.txt"),
});
const projectRow = fc.record({
  name: fc.constantFrom("A", "B", "C", "", "x".repeat(101)),
  key: fc.constantFrom("", "K1", "K2", "bad", "SECRET_KEY"),
  sources: fc.array(sourceRow, { maxLength: 3 }),
});
const credentialRow = fc.record({
  urlPrefix: fc.constantFrom(...prefixes),
  service: fc.constantFrom("", "gitlab", "github", "svn"),
  tokenEnv: fc.constantFrom("T1", "T2", "bad", ""),
});
const memberRow = fc.record({
  name: fc.constantFrom("山田", "鈴木", "", "SECRET"),
  accounts: fc.array(fc.constantFrom("a", "b", " ", "SECRET"), { maxLength: 3 }),
});
const groupRow = fc.record({
  name: fc.constantFrom("v1", "v2", "", "SECRET"),
  milestones: fc.array(fc.constantFrom("m1", "m2", "m3", "SECRET"), { maxLength: 3 }),
});
const draft = fc.record({
  projects: fc.array(projectRow, { maxLength: 4 }),
  credentials: fc.array(credentialRow, { maxLength: 4 }),
  members: fc.array(memberRow, { maxLength: 4 }),
  milestoneGroups: fc.array(groupRow, { maxLength: 3 }),
});

/** Web のサーバーと同じ読み方(DB の設定を usableSettings で検査し、parseSettings で取得元にする) */
function usedAll(d: SettingsDraft): boolean {
  const values = draftToSettings(d);
  const document = {
    projects: (values.projects ?? []) as SettingsDocument["projects"],
    credentials: (values.credentials ?? []) as SettingsDocument["credentials"],
    members: (values.members ?? []) as SettingsDocument["members"],
    milestoneGroups: (values.milestoneGroups ?? []) as SettingsDocument["milestoneGroups"],
  };
  const usable = usableSettings(document);
  const loaded = parseSettings(usable.value.projects, usable.value.credentials, {
    origin: "user",
    home: "/",
  });
  return (
    usable.issues.length === 0 &&
    loaded.issues.length === 0 &&
    loaded.projects.length === d.projects.length &&
    loaded.credentials.length === d.credentials.length &&
    usable.value.members.length === d.members.length &&
    usable.value.milestoneGroups.length === d.milestoneGroups.length
  );
}

describe("settings-draft の性質(docs/品質.md)", () => {
  test.prop([draft])("(1) 保存の検査を通る設定は、読んだときにすべて使われる", (d) => {
    if (validateDraft(d).length === 0) expect(usedAll(d)).toBe(true);
  });

  test.prop([draft])(
    "(2) 読んだときに行が消えない設定は、members と milestoneGroups の name の重なりを除いて、保存の検査を通る",
    (d) => {
      if (!usedAll(d)) return;
      const names = d.members.map((m) => m.name);
      const hasDuplicate = new Set(names).size !== names.length;
      const groupNames = d.milestoneGroups.map((g) => g.name);
      const hasGroupDuplicate = new Set(groupNames).size !== groupNames.length;
      const kinds = validateDraft(d).map((i) => i.kind);
      expect(kinds.filter((k) => k !== "name-duplicate")).toEqual([]);
      if (!hasDuplicate && !hasGroupDuplicate) expect(kinds).toEqual([]);
    },
  );

  test.prop([draft])("(3) 理由の文に、入力の値が入らない", (d) => {
    expect(JSON.stringify(validateDraft(d))).not.toContain("SECRET");
    const loaded = draftFromSettings(draftToSettings(d));
    expect(JSON.stringify(loaded.loadIssues)).not.toContain("SECRET");
  });

  test.prop([draft])("(4) 下書きから設定の値への変換は、入力の順番を保つ", (d) => {
    const values = draftToSettings(d);
    const names = (rows: unknown): unknown[] | undefined =>
      Array.isArray(rows) ? rows.map((r: { name?: unknown }) => r.name) : undefined;
    expect(names(values.projects)).toEqual(
      d.projects.length === 0 ? undefined : d.projects.map((p) => p.name),
    );
    expect(names(values.members)).toEqual(
      d.members.length === 0 ? undefined : d.members.map((m) => m.name),
    );
    const envs = Array.isArray(values.credentials)
      ? (values.credentials as { tokenEnv?: unknown }[]).map((c) => c.tokenEnv)
      : undefined;
    expect(envs).toEqual(
      d.credentials.length === 0 ? undefined : d.credentials.map((c) => c.tokenEnv),
    );
  });
});
