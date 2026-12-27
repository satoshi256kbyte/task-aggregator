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

/**
 * キーワードに当てはまるか。種類の違うキーワードはすべてに、同じ種類のキーワードはどれかに当てはまるもの。
 * 値が同じかは、大文字と小文字を区別しない。キーワードがなければ、いつも当てはまる
 */
export function matchesKeywords(task: Searchable, keywords: readonly Keyword[]): boolean {
  return KINDS.every((kind) => {
    const wanted = keywords.filter((k) => k.kind === kind).map((k) => k.value.toLowerCase());
    if (wanted.length === 0) return true;
    return valuesOf(task, kind).some((value) => wanted.includes(value.toLowerCase()));
  });
}

/** 同じ種類と値のキーワードは、1つにする */
export function addKeyword(keywords: readonly Keyword[], keyword: Keyword): Keyword[] {
  const exists = keywords.some(
    (k) => k.kind === keyword.kind && k.value.toLowerCase() === keyword.value.toLowerCase(),
  );
  return exists ? [...keywords] : [...keywords, keyword];
}
