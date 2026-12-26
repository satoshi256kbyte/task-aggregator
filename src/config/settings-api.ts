// HTTP API の設定の形と、設定の画面の下書きの検査(settings-draft.ts)をつなぐ。
// 検査は、設定のファイルから読むときと同じ部品を使い、新しい検査を作らない(docs/画面構成.md「HTTP API」)。
import type {
  ApiCredential,
  ApiMember,
  ApiProject,
  SettingsDocument,
  ValidationIssue,
} from "../core/messages";
import type { SettingsName } from "../core/settings-messages";
import { draftFromSettings, draftToSettings } from "./settings-draft";

export type CheckResult =
  { ok: true; value: SettingsDocument } | { ok: false; errors: ValidationIssue[] };

const NAMES: readonly SettingsName[] = ["projects", "credentials", "members"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 受け取った設定を検査し、通れば、保存する形にそろえる。
 * 落ちたものは、場所(`projects[1].sources[0]` の形)と、検査の間違いの種類だけを返す。入力した文字列は入れない。
 */
export function checkSettings(input: unknown): CheckResult {
  if (!isRecord(input)) return { ok: false, errors: [{ path: "", code: "shape" }] };
  const raw = {
    projects: input["projects"],
    credentials: input["credentials"],
    members: input["members"],
  };
  const missing: ValidationIssue[] = NAMES.filter((name) => !Array.isArray(raw[name])).map(
    (name) => ({
      path: name,
      code: "shape",
    }),
  );
  if (missing.length > 0) return { ok: false, errors: missing };

  const loaded = draftFromSettings(raw);
  if (loaded.oversize) return { ok: false, errors: [{ path: "", code: "too-many" }] };
  if (loaded.loadIssues.length > 0) {
    return {
      ok: false,
      errors: loaded.loadIssues.map((issue) => ({ path: issue.path, code: issue.kind })),
    };
  }
  const values = draftToSettings(loaded.draft);
  return {
    ok: true,
    value: {
      projects: (values.projects ?? []) as ApiProject[],
      credentials: (values.credentials ?? []) as ApiCredential[],
      members: (values.members ?? []) as ApiMember[],
    },
  };
}

/**
 * DB から読んだ設定を、読むときの決まりで検査する。通らない行は使わず、場所だけを返す。
 * 重なったときは、上を残す(docs/データ構造.md)。
 */
export function usableSettings(document: SettingsDocument): {
  value: SettingsDocument;
  issues: string[];
} {
  const loaded = draftFromSettings(document);
  if (loaded.loadIssues.length === 0) return { value: document, issues: [] };
  const issues = loaded.loadIssues.map((issue) => issue.path);
  const dropped = (name: SettingsName, index: number): boolean =>
    issues.some(
      (path) =>
        path === `${name}[${String(index)}]` || path.startsWith(`${name}[${String(index)}].`),
    );
  return {
    value: {
      projects: document.projects.filter((_, i) => !dropped("projects", i)),
      credentials: document.credentials.filter((_, i) => !dropped("credentials", i)),
      members: document.members.filter((_, i) => !dropped("members", i)),
    },
    issues,
  };
}
