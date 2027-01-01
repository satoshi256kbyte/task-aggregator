// 検索の履歴(docs/データ構造.md「検索の履歴」)。純粋な関数だけ。localStorage への読み書きは src/web/search-history-store.ts。
// 残すのは、札の種類と値と組み合わせ方だけ。読むときは外から来た文字として、1行ずつ検査する。
import { isMatchMode, KIND_LABELS, MATCH_NAMES } from "./search";
import type { Keyword, KeywordKind, MatchMode } from "./search";

export interface HistoryEntry {
  match: MatchMode;
  keywords: Keyword[];
}

export const HISTORY_VERSION = 1;
export const HISTORY_MAX_ENTRIES = 20;
export const HISTORY_MAX_PER_KIND = 10;
export const HISTORY_MAX_VALUE = 100;
/** 空の入力欄で出す件数 */
export const HISTORY_SHOWN_EMPTY = 10;
/** 文字を入れたときに出す件数 */
export const HISTORY_SHOWN_TYPING = 5;

function isKind(value: unknown): value is KeywordKind {
  return value === "assignee" || value === "milestone" || value === "tag";
}

/** 同じ種類で、大文字と小文字を区別しない同じ値は1つにする */
function dedupe(keywords: readonly Keyword[]): Keyword[] {
  const seen = new Set<string>();
  return keywords.filter((keyword) => {
    const key = `${keyword.kind}\u0000${keyword.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 検査を通る形に直す。通らなければ null(値が空か長い、種類ごとの件数の超過、札がない) */
export function cleanEntry(match: unknown, keywords: readonly unknown[]): HistoryEntry | null {
  if (!isMatchMode(match)) return null;
  const list: Keyword[] = [];
  for (const raw of keywords) {
    if (typeof raw !== "object" || raw === null) return null;
    const { kind, value } = raw as Record<string, unknown>;
    if (!isKind(kind) || typeof value !== "string") return null;
    if (value.length < 1 || value.length > HISTORY_MAX_VALUE) return null;
    list.push({ kind, value });
  }
  const unique = dedupe(list);
  if (unique.length === 0) return null;
  const counts = new Map<KeywordKind, number>();
  for (const keyword of unique) counts.set(keyword.kind, (counts.get(keyword.kind) ?? 0) + 1);
  if ([...counts.values()].some((count) => count > HISTORY_MAX_PER_KIND)) return null;
  return { match, keywords: unique };
}

/** 同じ条件かを決める鍵。組み合わせ方が同じで、札の集まりが、並びの順と大文字と小文字を問わず同じ */
export function entryKey(entry: HistoryEntry): string {
  const parts = entry.keywords.map((k) => `${k.kind}\u0000${k.value.toLowerCase()}`).sort();
  return `${entry.match}\u0001${parts.join("\u0001")}`;
}

/** localStorage の文字から履歴を読む。読めなければ空。通らない行は捨て、20件までに切り詰める */
export function parseHistory(text: string | null): HistoryEntry[] {
  if (text === null) return [];
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return [];
  const { version, entries } = body as Record<string, unknown>;
  if (version !== HISTORY_VERSION || !Array.isArray(entries)) return [];
  const result: HistoryEntry[] = [];
  for (const raw of entries as unknown[]) {
    if (result.length >= HISTORY_MAX_ENTRIES) break;
    if (typeof raw !== "object" || raw === null) continue;
    const { match, keywords } = raw as Record<string, unknown>;
    if (!Array.isArray(keywords)) continue;
    const entry = cleanEntry(match, keywords as unknown[]);
    if (entry !== null) result.push(entry);
  }
  return result;
}

export function serializeHistory(entries: readonly HistoryEntry[]): string {
  return JSON.stringify({
    version: HISTORY_VERSION,
    entries: entries.slice(0, HISTORY_MAX_ENTRIES).map((entry) => ({
      match: entry.match,
      keywords: entry.keywords.map(({ kind, value }) => ({ kind, value })),
    })),
  });
}

/** 条件を先頭へ記録する。同じ条件は1件にして先頭へ移す。20件を超えたら古いものから捨てる。札がないか、検査を通らなければそのまま */
export function recordHistory(
  entries: readonly HistoryEntry[],
  match: MatchMode,
  keywords: readonly Keyword[],
): HistoryEntry[] {
  const entry = cleanEntry(match, keywords);
  if (entry === null) return [...entries];
  const key = entryKey(entry);
  return [entry, ...entries.filter((other) => entryKey(other) !== key)].slice(
    0,
    HISTORY_MAX_ENTRIES,
  );
}

/** 履歴の1件を消す */
export function removeHistoryAt(entries: readonly HistoryEntry[], index: number): HistoryEntry[] {
  return entries.filter((_, i) => i !== index);
}

/** 消した1件を、元の位置へ戻す。20件を超えるときは、いちばん古いものを捨てる */
export function restoreHistory(
  entries: readonly HistoryEntry[],
  removed: readonly { index: number; entry: HistoryEntry }[],
): HistoryEntry[] {
  const result = [...entries];
  for (const { index, entry } of [...removed].sort((a, b) => a.index - b.index)) {
    result.splice(Math.min(index, result.length), 0, entry);
  }
  return result.slice(0, HISTORY_MAX_ENTRIES);
}

/** 入力欄の文字に合う履歴。空なら新しい順に10件、文字があれば札の値にその文字を含むものを5件まで */
export function historyFor(entries: readonly HistoryEntry[], text: string): HistoryEntry[] {
  const needle = text.trim().toLowerCase();
  if (needle === "") return entries.slice(0, HISTORY_SHOWN_EMPTY);
  return entries
    .filter((entry) => entry.keywords.some((k) => k.value.toLowerCase().includes(needle)))
    .slice(0, HISTORY_SHOWN_TYPING);
}

/** 読み上げと表示の文字。「担当者: 山田 太郎、タグ: 重要、すべて」 */
export function historyLabel(entry: HistoryEntry): string {
  const keywords = entry.keywords.map((k) => `${KIND_LABELS[k.kind]}: ${k.value}`);
  return [...keywords, MATCH_NAMES[entry.match]].join("、");
}
