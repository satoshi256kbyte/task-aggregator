// 名寄せの一時データを、同じタブの sessionStorage で受け渡す(docs/画面構成.md)。
// URL に置かないのは、表記が履歴、アクセスログ、参照元へ残るのを避けるため。値はエラーにもログにも出さない。
import { NAME_MATCHING_STORAGE_KEY, parseHandoff, serializeHandoff } from "../core/name-matching";
import type { HandoffReading, NameMatchingHandoff } from "../core/name-matching";

export type HandoffStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** 使えないブラウザーの設定では、項目に触れるだけで例外になるので、null にする */
export function sessionStore(): HandoffStore | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** 書けたか。書けなければ呼んだ側が、画面に知らせる */
export function writeHandoff(store: HandoffStore | null, handoff: NameMatchingHandoff): boolean {
  if (store === null) return false;
  try {
    store.setItem(NAME_MATCHING_STORAGE_KEY, serializeHandoff(handoff));
    return true;
  } catch {
    return false;
  }
}

/** 1回だけ読む。読んだら消す。形が違うときも消す */
export function consumeHandoff(store: HandoffStore | null): HandoffReading {
  if (store === null) return { kind: "none" };
  let raw: string | null;
  try {
    raw = store.getItem(NAME_MATCHING_STORAGE_KEY);
  } catch {
    return { kind: "invalid" };
  }
  try {
    store.removeItem(NAME_MATCHING_STORAGE_KEY);
  } catch {
    // 消せなくても、読めた値は使う。次に開いたときにもう一度入るおそれは、読み込みの1回に限る
  }
  return parseHandoff(raw);
}
