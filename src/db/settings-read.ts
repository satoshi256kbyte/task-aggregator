// 設定を読む関数だけ(書く関数は settings-write.ts)。MCP などの読み取り専用の層は、こちらだけを import できる。
import { validateSettings } from "../config/settings-validate";
import type {
  ApiMember,
  ApiProject,
  ApiSourceObject,
  SettingsDocument,
  SettingsResponse,
} from "../core/messages";
import type { Db } from "./open";

export interface ReadSettingsResult {
  settings: SettingsResponse;
  /** 使わなかった行の場所。`members[2].name` の形で、設定の値は入れない */
  issues: string[];
}

export function readRevision(db: Db): number {
  const row = db.prepare("SELECT revision FROM settings_meta WHERE id = 1").get() as
    { revision: number } | undefined;
  return row?.revision ?? 0;
}

interface ProjectRow {
  id: number;
  name: string;
  key: string | null;
}
interface SourceRow {
  project_id: number;
  url: string;
  start_field: string | null;
  due_field: string | null;
  csv: string | null;
}
interface CredentialRow {
  url_prefix: string;
  service: string | null;
  token_env: string;
}
interface MemberRow {
  id: number;
  name: string;
}
interface AccountRow {
  member_id: number;
  account: string;
}

function readDocument(db: Db): SettingsDocument {
  const sources = db
    .prepare(
      "SELECT project_id, url, start_field, due_field, csv FROM project_sources ORDER BY project_id, position",
    )
    .all() as SourceRow[];
  const projects: ApiProject[] = (
    db.prepare("SELECT id, name, key FROM projects ORDER BY position").all() as ProjectRow[]
  ).map((row) => {
    const own = sources
      .filter((s) => s.project_id === row.id)
      .map((s): string | ApiSourceObject => {
        if (s.start_field === null && s.due_field === null && s.csv === null) return s.url;
        const object: ApiSourceObject = { url: s.url };
        if (s.start_field !== null) object.startField = s.start_field;
        if (s.due_field !== null) object.dueField = s.due_field;
        if (s.csv !== null) object.csv = s.csv;
        return object;
      });
    const project: ApiProject = { name: row.name, sources: own };
    if (row.key !== null) project.key = row.key;
    return project;
  });

  const credentials = (
    db
      .prepare("SELECT url_prefix, service, token_env FROM credentials ORDER BY position")
      .all() as CredentialRow[]
  ).map((row) => {
    const credential: SettingsDocument["credentials"][number] = {
      urlPrefix: row.url_prefix,
      tokenEnv: row.token_env,
    };
    if (row.service === "backlog" || row.service === "github" || row.service === "gitlab") {
      credential.service = row.service;
    }
    return credential;
  });

  const accounts = db
    .prepare("SELECT member_id, account FROM member_accounts ORDER BY member_id, position")
    .all() as AccountRow[];
  const members: ApiMember[] = (
    db.prepare("SELECT id, name FROM members ORDER BY position").all() as MemberRow[]
  ).map((row) => ({
    name: row.name,
    accounts: accounts.filter((a) => a.member_id === row.id).map((a) => a.account),
  }));

  return { projects, credentials, members };
}

/** `/members/2/name` を `members[2].name` にする */
function placeOf(path: string): string {
  return path
    .split("/")
    .slice(1)
    .map((segment, index) =>
      /^[0-9]+$/.test(segment) ? `[${segment}]` : `${index === 0 ? "" : "."}${segment}`,
    )
    .join("");
}

/**
 * 設定を読む。DB を直接書き換えられたときのために、保存の検査と同じ検査を通し、
 * 通らない行は使わずに、場所だけを通知する(重なったときは上を残す)。
 */
export function readSettings(db: Db): ReadSettingsResult {
  const revision = readRevision(db);
  const document = readDocument(db);
  const result = validateSettings(document);
  if (result.ok) return { settings: { revision, ...document }, issues: [] };

  const drop: Record<"projects" | "credentials" | "members", Set<number>> = {
    projects: new Set(),
    credentials: new Set(),
    members: new Set(),
  };
  const issues: string[] = [];
  for (const issue of result.errors) {
    issues.push(placeOf(issue.path));
    const [kind, index] = issue.path.split("/").slice(1);
    if (
      (kind === "projects" || kind === "credentials" || kind === "members") &&
      /^[0-9]+$/.test(index ?? "")
    ) {
      drop[kind].add(Number(index));
    }
  }
  const keep = <T>(rows: T[], dropped: Set<number>): T[] => rows.filter((_, i) => !dropped.has(i));
  return {
    settings: {
      revision,
      projects: keep(document.projects, drop.projects),
      credentials: keep(document.credentials, drop.credentials),
      members: keep(document.members, drop.members),
    },
    issues,
  };
}
