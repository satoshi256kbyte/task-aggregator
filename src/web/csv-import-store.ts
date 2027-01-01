// 「案件の追加へ進む」の一時データを、同じタブの sessionStorage で受け渡す(docs/画面構成.md)。
// 値は、URL、ログ、エラーの文に入れない。
import {
  CSV_IMPORT_STORAGE_KEY,
  parseCsvHandoff,
  serializeCsvHandoff,
} from "../core/csv-import-handoff";
import type { CsvHandoffReading, CsvImportHandoff } from "../core/csv-import-handoff";
import type { HandoffStore } from "./name-matching-store";

/** 書けたか。書けなければ呼んだ側が、画面に知らせる */
export function writeCsvHandoff(store: HandoffStore | null, handoff: CsvImportHandoff): boolean {
  if (store === null) return false;
  try {
    store.setItem(CSV_IMPORT_STORAGE_KEY, serializeCsvHandoff(handoff));
    return true;
  } catch {
    return false;
  }
}

/** 1回だけ読む。読んだら消す。形が違うときも消す */
export function consumeCsvHandoff(store: HandoffStore | null): CsvHandoffReading {
  if (store === null) return { kind: "none" };
  let raw: string | null;
  try {
    raw = store.getItem(CSV_IMPORT_STORAGE_KEY);
  } catch {
    return { kind: "invalid" };
  }
  try {
    store.removeItem(CSV_IMPORT_STORAGE_KEY);
  } catch {
    // 消せなくても、読めた値は使う
  }
  return parseCsvHandoff(raw);
}
