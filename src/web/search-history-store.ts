// 検索の履歴の localStorage への薄い読み書き(docs/データ構造.md「検索の履歴」)。中身の検査は src/core/search-history.ts。
// 使えない(例外が出る、容量が足りない)ときは、履歴なしで動く。例外は画面に出さず、外へ送らない。
import { parseHistory, serializeHistory } from "../core/search-history";
import type { HistoryEntry } from "../core/search-history";

export const SEARCH_HISTORY_KEY = "task-aggregator.search-history";

function defaultStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** storage が undefined ならブラウザーの localStorage。null は使えないこと */
function storageOf(storage: Storage | null | undefined): Storage | undefined {
  return storage === null ? undefined : (storage ?? defaultStorage());
}

export function readSearchHistory(storage?: Storage | null): HistoryEntry[] {
  try {
    return parseHistory(storageOf(storage)?.getItem(SEARCH_HISTORY_KEY) ?? null);
  } catch {
    return [];
  }
}

export function writeSearchHistory(
  entries: readonly HistoryEntry[],
  storage?: Storage | null,
): void {
  try {
    const target = storageOf(storage);
    if (entries.length === 0) target?.removeItem(SEARCH_HISTORY_KEY);
    else target?.setItem(SEARCH_HISTORY_KEY, serializeHistory(entries));
  } catch {
    // 書けないブラウザーでも、画面の絞り込みは続ける。
  }
}
