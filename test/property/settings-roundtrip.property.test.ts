import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fc, test } from "@fast-check/vitest";
import { afterAll, beforeAll, expect } from "vitest";
import { checkSettings } from "../../src/config/settings-api";
import type { ApiProject, ApiSourceObject, SettingsDocument } from "../../src/core/messages";
import { loadMigrations, migrate } from "../../src/db/migrate";
import { openDatabase } from "../../src/db/open";
import type { Db } from "../../src/db/open";
import { readSettings } from "../../src/db/settings-read";
import { saveSettings } from "../../src/db/settings-write";
import { BASE, json, makeApp } from "../unit/server/support";
import type { TestApp } from "../unit/server/support";
import { withoutIds } from "../helpers/project-ids";

let dir: string;
let db: Db;
let app: TestApp;
beforeAll(() => {
  app = makeApp();
  dir = mkdtempSync(join(tmpdir(), "tmt-prop-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterAll(() => {
  app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const text = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim() !== "");
const slug = fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/);
const field = fc.string({ minLength: 1, maxLength: 12 });

const source: fc.Arbitrary<string | ApiSourceObject> = fc.oneof(
  slug.map((s) => `https://github.com/org/${s}`),
  slug.map((s) => `https://gitlab.com/group/${s}`),
  slug.map((s) => `https://example.backlog.com/projects/${s.toUpperCase()}`),
  fc.record({ url: slug.map((s) => `https://github.com/org/${s}`), dueField: field }),
  fc.record(
    {
      url: slug.map((s) => `https://example.backlog.com/projects/${s.toUpperCase()}`),
      csv: slug.map((s) => `/csv/${s}.csv`),
    },
    { requiredKeys: ["url", "csv"] },
  ),
);

const project: fc.Arbitrary<Omit<ApiProject, "name" | "key">> = fc.record({
  sources: fc.array(source, { minLength: 1, maxLength: 4 }),
});

const documentArb: fc.Arbitrary<SettingsDocument> = fc
  .record({
    names: fc.uniqueArray(text, { maxLength: 4 }),
    keys: fc.uniqueArray(fc.stringMatching(/^[A-Z][A-Z0-9_]{0,10}$/), { maxLength: 4 }),
    bodies: fc.array(project, { maxLength: 4, minLength: 4 }),
    withKey: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
    prefixes: fc.uniqueArray(slug, { maxLength: 3 }),
    memberNames: fc.uniqueArray(text, { maxLength: 3 }),
    groupNames: fc.uniqueArray(text, { maxLength: 3 }),
    groupMilestones: fc.uniqueArray(slug, { minLength: 6, maxLength: 6 }),
    accounts: fc.array(
      fc.array(fc.stringMatching(/^[a-z0-9]{1,8}$/), { minLength: 1, maxLength: 3 }),
      {
        minLength: 3,
        maxLength: 3,
      },
    ),
  })
  .map((r) => ({
    projects: r.names.map((name, i) => {
      const key = r.withKey[i] === true ? r.keys[i] : undefined;
      return {
        name,
        ...(key === undefined ? {} : { key }),
        ...(r.bodies[i] as { sources: ApiProject["sources"] }),
      };
    }),
    credentials: r.prefixes.map((p) => ({
      urlPrefix: `https://github.com/${p}/`,
      tokenEnv: `GITHUB_TOKEN_${p.toUpperCase().replace(/-/g, "_")}`,
    })),
    members: r.memberNames.map((name, i) => ({ name, accounts: r.accounts[i] ?? ["x"] })),
    // 名前は組どうしで重ならないよう、全体で重複のない6つを2つずつ配る
    milestoneGroups: r.groupNames.map((name, i) => ({
      name,
      milestones: r.groupMilestones.slice(i * 2, i * 2 + 2),
    })),
  }));

test.prop([documentArb], { numRuns: 100 })(
  "検査を通る設定は、保存して読み戻すと、同じ中身になる",
  (document) => {
    expect(checkSettings(document)).toEqual({ ok: true, value: document });
    const before = readSettings(db).settings.revision;
    const saved = saveSettings(db, document, before);
    expect(saved).toEqual({ ok: true, revision: before + 1 });
    const read = readSettings(db);
    expect(read.issues).toEqual([]);
    expect(withoutIds(read.settings)).toEqual({ revision: before + 1, ...document });
  },
);

test.prop([documentArb], { numRuns: 50 })(
  "同じ設定を2回保存しても、revision 以外は変わらない",
  (document) => {
    const first = readSettings(db).settings.revision;
    saveSettings(db, document, first);
    const once = readSettings(db).settings;
    saveSettings(db, document, first + 1);
    const twice = readSettings(db).settings;
    expect({ ...withoutIds(twice), revision: 0 }).toEqual({ ...withoutIds(once), revision: 0 });
    expect(twice.revision).toBe(once.revision + 1);
  },
);

test.prop([documentArb, text], { numRuns: 50 })(
  "検査で落ちる設定を PUT しても、422 で、保存の前後で設定が変わらない",
  async (document, name) => {
    const broken: SettingsDocument = {
      ...document,
      projects: [{ name, sources: ["ftp://bad.example/x"] }, ...document.projects],
    };
    const readBody = async () =>
      (await (await app.app.request(`${BASE}/api/settings`)).json()) as { revision: number };
    const before = await readBody();
    const res = await app.app.request(
      `${BASE}/api/settings`,
      json({ revision: before.revision, ...broken }),
    );
    expect(res.status).toBe(422);
    expect(await readBody()).toEqual(before);
  },
);
