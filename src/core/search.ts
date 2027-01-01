// 検索ボックスの候補と当てはまり(docs/画面構成.md「検索ボックス」)。画面の中だけで使い、API は呼ばない。
import { compareCodePoints } from "./assignee";

export type KeywordKind = "assignee" | "milestone" | "tag";

export interface Keyword {
  kind: KeywordKind;
  value: string;
}

/** 検索に使う、タスクの値。担当者は名寄せしたあとの名前 */
export interface Searchable {
  assigneeNames: readonly string[];
  milestones: readonly string[];
  tags: readonly string[];
}

export const KIND_LABELS: Record<KeywordKind, string> = {
  assignee: "担当者",
  milestone: "マイルストーン",
  tag: "タグ",
};

/** 読み上げの短い名前(「組み合わせ方: すべて。12件」) */
export const MATCH_NAMES: Record<MatchMode, string> = {
  "by-kind": "標準",
  all: "すべて",
  any: "どれか",
};

/** 切り替えの選びの名前 */
export const MATCH_LABELS: Record<MatchMode, string> = {
  "by-kind": "標準",
  all: "すべて(AND)",
  any: "どれか(OR)",
};

const KINDS: readonly KeywordKind[] = ["assignee", "milestone", "tag"];
const MAX_PER_KIND = 10;

function valuesOf(task: Searchable, kind: KeywordKind): readonly string[] {
  switch (kind) {
    case "assignee":
      return task.assigneeNames;
    case "milestone":
      return task.milestones;
    case "tag":
      return task.tags;
  }
}

/**
 * 入れた文字を含む値を、担当者、マイルストーン、タグの順に、種類ごとに件数の多い順(同じなら辞書順)で10件まで返す。
 * 大文字と小文字は区別しない。同じ値は1つにまとめる。文字が空なら、候補は出さない
 */
export function suggestions(tasks: readonly Searchable[], text: string): Keyword[] {
  const needle = text.trim().toLowerCase();
  if (needle === "") return [];
  const result: Keyword[] = [];
  for (const kind of KINDS) {
    const counts = new Map<string, number>();
    for (const task of tasks) {
      // 1つのタスクに同じ値が2つあっても、1件と数える
      for (const value of new Set(valuesOf(task, kind))) {
        if (value.toLowerCase().includes(needle)) counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    const ranked = [...counts.entries()]
      .sort(([a, x], [b, y]) => y - x || compareCodePoints(a, b))
      .slice(0, MAX_PER_KIND)
      .map(([value]) => ({ kind, value }));
    result.push(...ranked);
  }
  return result;
}

/** 組み合わせ方。`by-kind` が標準(これまでの決まり)、`all` はすべて(AND)、`any` はどれか(OR) */
export type MatchMode = "by-kind" | "all" | "any";

export const MATCH_MODES: readonly MatchMode[] = ["by-kind", "all", "any"];

export function isMatchMode(value: unknown): value is MatchMode {
  return value === "by-kind" || value === "all" || value === "any";
}

function hasValue(task: Searchable, keyword: Keyword): boolean {
  const wanted = keyword.value.toLowerCase();
  return valuesOf(task, keyword.kind).some((value) => value.toLowerCase() === wanted);
}

/**
 * キーワードに当てはまるか。`by-kind`(既定)は、種類の違うキーワードはすべてに、同じ種類のキーワードはどれかに当てはまるもの。
 * `all` は、すべてのキーワードに。`any` は、どれか1つに当てはまるもの。
 * 値が同じかは、大文字と小文字を区別しない。キーワードがなければ、どの組み合わせ方でも、いつも当てはまる
 */
export function matchesKeywords(
  task: Searchable,
  keywords: readonly Keyword[],
  match: MatchMode = "by-kind",
): boolean {
  if (keywords.length === 0) return true;
  if (match === "all") return keywords.every((keyword) => hasValue(task, keyword));
  if (match === "any") return keywords.some((keyword) => hasValue(task, keyword));
  return KINDS.every((kind) => {
    const ofKind = keywords.filter((k) => k.kind === kind);
    if (ofKind.length === 0) return true;
    return ofKind.some((keyword) => hasValue(task, keyword));
  });
}

/** 同じ種類と値のキーワードは、1つにする */
export function addKeyword(keywords: readonly Keyword[], keyword: Keyword): Keyword[] {
  const exists = keywords.some(
    (k) => k.kind === keyword.kind && k.value.toLowerCase() === keyword.value.toLowerCase(),
  );
  return exists ? [...keywords] : [...keywords, keyword];
}

/** 札を1つ外す。外したあとの並びは、外した1つを除いた元の並びと同じ */
export function removeKeywordAt(keywords: readonly Keyword[], index: number): Keyword[] {
  return keywords.filter((_, i) => i !== index);
}
