// 設定を書く関数だけ。読み取り専用の層(MCP)は、このファイルを import できない(ESLint の no-restricted-imports)。
import type { SettingsDocument } from "../core/messages";
import type { Db } from "./open";
import { readRevision } from "./settings-read";

export type SaveResult =
  | { ok: true; revision: number }
  /** `revision` が違う。何も書いていない。`revision` は、いまの値 */
  | { ok: false; reason: "conflict"; revision: number }
  /** 保存にある `id` の案件が DB にない。何も書いていない。`index` は、`projects` の何行目か */
  | { ok: false; reason: "unknown-project"; index: number };

/**
 * 4つの設定を、1つのトランザクションで書き、`revision` を 1 増やす。案件は、`id` のある行を更新し、
 * `id` のない行を足し、保存に現れない `id` の案件だけを消す(保存した検索条件は、案件の行と一緒に残る)。
 * ほかの3つは入れ直す。
 * `expectedRevision` が、いまの値と違えば、何も書かない。検査は、呼び出し側が済ませてから渡す。
 */
export function saveSettings(
  db: Db,
  document: SettingsDocument,
  expectedRevision: number,
): SaveResult {
  const run = db.transaction((): SaveResult => {
    const current = readRevision(db);
    if (current !== expectedRevision) return { ok: false, reason: "conflict", revision: current };

    const existing = new Set(
      (db.prepare("SELECT id FROM projects").all() as { id: number }[]).map((row) => row.id),
    );
    const unknown = document.projects.findIndex(
      (project) => project.id !== undefined && !existing.has(project.id),
    );
    if (unknown >= 0) return { ok: false, reason: "unknown-project", index: unknown };

    const kept = new Set(
      document.projects.flatMap((project) => (project.id === undefined ? [] : [project.id])),
    );
    const removeProject = db.prepare("DELETE FROM projects WHERE id = ?");
    for (const id of existing) {
      if (!kept.has(id)) removeProject.run(id);
    }

    db.exec(
      "DELETE FROM project_sources; DELETE FROM credentials; DELETE FROM member_accounts; DELETE FROM members; DELETE FROM milestone_group_names; DELETE FROM milestone_groups;",
    );

    const insertProject = db.prepare("INSERT INTO projects (position, name, key) VALUES (?, ?, ?)");
    const updateProject = db.prepare(
      "UPDATE projects SET position = ?, name = ?, key = ? WHERE id = ?",
    );
    const insertSource = db.prepare(
      "INSERT INTO project_sources (project_id, position, url, start_field, due_field, csv) VALUES (?, ?, ?, ?, ?, ?)",
    );
    document.projects.forEach((project, position) => {
      let id: number;
      if (project.id === undefined) {
        id = Number(insertProject.run(position, project.name, project.key ?? null).lastInsertRowid);
      } else {
        id = project.id;
        updateProject.run(position, project.name, project.key ?? null, id);
      }
      project.sources.forEach((source, order) => {
        const object = typeof source === "string" ? { url: source } : source;
        insertSource.run(
          id,
          order,
          object.url,
          object.startField ?? null,
          object.dueField ?? null,
          object.csv ?? null,
        );
      });
    });

    const insertCredential = db.prepare(
      "INSERT INTO credentials (position, url_prefix, service, token_env) VALUES (?, ?, ?, ?)",
    );
    document.credentials.forEach((credential, position) => {
      insertCredential.run(
        position,
        credential.urlPrefix,
        credential.service ?? null,
        credential.tokenEnv,
      );
    });

    const insertMember = db.prepare("INSERT INTO members (position, name) VALUES (?, ?)");
    const insertAccount = db.prepare(
      "INSERT INTO member_accounts (member_id, position, account) VALUES (?, ?, ?)",
    );
    document.members.forEach((member, position) => {
      const id = Number(insertMember.run(position, member.name).lastInsertRowid);
      member.accounts.forEach((account, order) => {
        insertAccount.run(id, order, account);
      });
    });

    const insertGroup = db.prepare("INSERT INTO milestone_groups (position, name) VALUES (?, ?)");
    const insertMilestone = db.prepare(
      "INSERT INTO milestone_group_names (group_id, position, milestone) VALUES (?, ?, ?)",
    );
    document.milestoneGroups.forEach((group, position) => {
      const id = Number(insertGroup.run(position, group.name).lastInsertRowid);
      group.milestones.forEach((milestone, order) => {
        insertMilestone.run(id, order, milestone);
      });
    });

    const next = current + 1;
    db.prepare("UPDATE settings_meta SET revision = ? WHERE id = 1").run(next);
    return { ok: true, revision: next };
  });
  return run.immediate();
}
