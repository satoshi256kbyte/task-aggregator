// HTTP API の設定の形と、設定の画面の下書きの検査(settings-draft.ts)をつなぐ。
// 検査は、設定のファイルから読むときと同じ部品を使い、新しい検査を作らない(docs/画面構成.md「HTTP API」)。
import type {
  ApiCredential,
  ApiMember,
  ApiMilestoneGroup,
  ApiProject,
  SettingsDocument,
  ValidationIssue,
} from "../core/messages";
import type { SettingsIssue, SettingsName } from "../core/settings-messages";
import { draftFromSettings, draftToSettings } from "./settings-draft";

export type CheckResult =
  { ok: true; value: SettingsDocument } | { ok: false; errors: ValidationIssue[] };

/** 必ず配列で受け取る設定。`milestoneGroups` は、なければ空として受ける(前の版の画面と手順からの保存を通すため) */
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
    milestoneGroups: input["milestoneGroups"] ?? [],
  };
  const missing: ValidationIssue[] = [...NAMES, "milestoneGroups" as const]
    .filter((name) => !Array.isArray(raw[name]))
    .map((name) => ({
      path: name,
      code: "shape",
    }));
  if (missing.length > 0) return { ok: false, errors: missing };

  const loaded = draftFromSettings(raw);
  if (loaded.oversize) return { ok: false, errors: [{ path: "", code: "shape" }] };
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
      milestoneGroups: (values.milestoneGroups ?? []) as ApiMilestoneGroup[],
    },
  };
}

/**
 * 読むときに使う組。名前の重なりは、その名前だけをあとの組から外し、2つ未満になった組は使わない。
 * ほかの間違いがある組は、組ごと使わない(docs/データ構造.md「milestoneGroups」)
 */
function usableGroups(
  groups: readonly ApiMilestoneGroup[],
  issues: readonly SettingsIssue[],
): ApiMilestoneGroup[] {
  return groups.flatMap((group, i) => {
    const at = `milestoneGroups[${String(i)}]`;
    const mine = issues.filter((issue) => issue.path === at || issue.path.startsWith(`${at}.`));
    if (mine.some((issue) => issue.kind !== "milestone-duplicate")) return [];
    const overlapped = new Set(mine.map((issue) => issue.path));
    const kept = group.milestones.filter(
      (_, j) => !overlapped.has(`${at}.milestones[${String(j)}]`),
    );
    return kept.length < 2 ? [] : [{ ...group, milestones: kept }];
  });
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
      milestoneGroups: usableGroups(document.milestoneGroups, loaded.loadIssues),
    },
    issues,
  };
}
