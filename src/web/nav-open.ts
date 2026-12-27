export const NAV_OPEN_KEY = "task-aggregator.nav-open";

/** localStorage の値を読めない環境では、既定の開いた状態にする。 */
export function readNavOpen(storage?: Storage): boolean {
  try {
    const value =
      storage?.getItem(NAV_OPEN_KEY) ??
      (typeof window === "undefined" ? null : window.localStorage.getItem(NAV_OPEN_KEY));
    return value !== "false";
  } catch {
    return true;
  }
}

/** 開閉の好みだけをブラウザー内へ保存する。 */
export function writeNavOpen(open: boolean, storage?: Storage): void {
  try {
    (storage ?? (typeof window === "undefined" ? undefined : window.localStorage))?.setItem(
      NAV_OPEN_KEY,
      String(open),
    );
  } catch {
    // 保存できないブラウザーでも、現在の画面の開閉は続ける。
  }
}
