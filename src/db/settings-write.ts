// 設定を書く関数だけ。読み取り専用の層(MCP)は、このファイルを import できない(ESLint の no-restricted-imports)。
import type { SettingsDocument } from "../core/messages";
import type { Db } from "./open";
import { readRevision } from "./settings-read";

export type SaveResult =
  | { ok: true; revision: number }
  /** `revision` が違う。何も書いていない。`revision` は、いまの値 */
  | { ok: false; reason: "conflict"; revision: number };

/**
 * 4つの設定を、1つのトランザクションで入れ直し、`revision` を 1 増やす。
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

    db.exec(
      "DELETE FROM project_sources; DELETE FROM projects; DELETE FROM credentials; DELETE FROM member_accounts; DELETE FROM members; DELETE FROM milestone_group_names; DELETE FROM milestone_groups;",
    );

    const insertProject = db.prepare("INSERT INTO projects (position, name, key) VALUES (?, ?, ?)");
    const insertSource = db.prepare(
      "INSERT INTO project_sources (project_id, position, url, start_field, due_field, csv) VALUES (?, ?, ?, ?, ?, ?)",
    );
    document.projects.forEach((project, position) => {
      const id = Number(
        insertProject.run(position, project.name, project.key ?? null).lastInsertRowid,
      );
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
