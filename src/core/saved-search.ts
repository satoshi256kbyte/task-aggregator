import { isMatchMode } from "./search";
import type { Keyword, MatchMode } from "./search";

export type SavedSearchIssueCode =
  | "shape"
  | "name-length"
  | "match"
  | "keyword-shape"
  | "keyword-kind"
  | "keyword-value"
  | "keyword-duplicate"
  | "keyword-limit";

export interface SavedSearchIssue {
  path: string;
  code: SavedSearchIssueCode;
}

export interface SavedSearchInput {
  name: string;
  /** 組み合わせ方。省略されたときは by-kind */
  match: MatchMode;
  keywords: Keyword[];
}

export type SavedSearchValidation =
  { ok: true; value: SavedSearchInput } | { ok: false; errors: SavedSearchIssue[] };

const MAX_NAME = 100;
const MAX_KEYWORDS_PER_KIND = 10;

/** 同じ種類と値のキーワードを、大文字小文字を区別せず1つにする。 */
export function normalizeKeywords(keywords: readonly Keyword[]): Keyword[] {
  const seen = new Set<string>();
  return keywords.filter((keyword) => {
    const key = `${keyword.kind}\u0000${keyword.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Web API から受け取った保存条件を、値を返さず検査する。 */
export function validateSavedSearchInput(input: unknown): SavedSearchValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: [{ path: "", code: "shape" }] };
  }
  const record = input as Record<string, unknown>;
  const errors: SavedSearchIssue[] = [];
  const rawName = record.name;
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (typeof rawName !== "string" || name.length < 1 || name.length > MAX_NAME) {
    errors.push({ path: "name", code: "name-length" });
  }

  // match は省略できる。省略すると by-kind(これまでの決まり)
  const rawMatch = record.match;
  if (rawMatch !== undefined && !isMatchMode(rawMatch)) {
    errors.push({ path: "match", code: "match" });
  }

  const rawKeywords = record.keywords;
  if (!Array.isArray(rawKeywords)) {
    errors.push({ path: "keywords", code: "keyword-shape" });
    return { ok: false, errors };
  }

  const keywords: Keyword[] = [];
  const counts = new Map<Keyword["kind"], number>();
  const seen = new Set<string>();
  rawKeywords.forEach((raw, index) => {
    const path = `keywords[${String(index)}]`;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      errors.push({ path, code: "keyword-shape" });
      return;
    }
    const value = raw as Record<string, unknown>;
    const kind = value.kind;
    const keywordValue = value.value;
    if (kind !== "assignee" && kind !== "milestone" && kind !== "tag") {
      errors.push({ path: `${path}.kind`, code: "keyword-kind" });
      return;
    }
    if (typeof keywordValue !== "string" || keywordValue.length === 0) {
      errors.push({ path: `${path}.value`, code: "keyword-value" });
      return;
    }
    const key = `${kind}\u0000${keywordValue.toLowerCase()}`;
    if (seen.has(key)) errors.push({ path, code: "keyword-duplicate" });
    seen.add(key);
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    if (count > MAX_KEYWORDS_PER_KIND) errors.push({ path, code: "keyword-limit" });
    keywords.push({ kind, value: keywordValue });
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      match: isMatchMode(rawMatch) ? rawMatch : "by-kind",
      keywords: normalizeKeywords(keywords),
    },
  };
}

/** DB から読んだ行が保存条件として使えるかを値なしで確かめる。 */
export function usableSavedSearch(input: unknown): SavedSearchInput | null {
  const result = validateSavedSearchInput(input);
  return result.ok ? result.value : null;
}

export const savedSearchLimits = {
  maxName: MAX_NAME,
  maxKeywordsPerKind: MAX_KEYWORDS_PER_KIND,
};
