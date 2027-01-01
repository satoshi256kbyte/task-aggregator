// CSV の取り込みの様子を、画面で1か所だけが問い合わせて持つ(docs/画面構成.md「CSV の取り込みの操作」)。
// 進んでいる間(`running` が真)だけ、2秒ごとに問い合わせる。古い応答が新しい状態を上書きしないよう、番号を振る。
import { useEffect, useRef, useState } from "preact/hooks";
import type { CsvImportState } from "../../core/messages";
import type { CsvImportApi } from "./api";

export const CSV_IMPORT_POLL_MS = 2000;

export interface CsvImportStore {
  get: () => CsvImportState | null;
  /** 1回問い合わせる */
  refresh: () => Promise<void>;
  /** 応答を待つ問い合わせを出す前に取る番号 */
  stamp: () => number;
  accept: (stamp: number, state: CsvImportState) => boolean;
  subscribe: (listener: (state: CsvImportState) => void) => () => void;
  dispose: () => void;
}

export function createCsvImportStore(api: CsvImportApi, pollMs: number): CsvImportStore {
  let issued = 0;
  let applied = 0;
  let current: CsvImportState | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  const listeners = new Set<(state: CsvImportState) => void>();

  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };
  const store: CsvImportStore = {
    get: () => current,
    stamp: () => ++issued,
    accept(stamp, state) {
      if (disposed || stamp <= applied) return false;
      applied = stamp;
      current = state;
      if (state.running) {
        timer ??= setInterval(() => {
          void store.refresh();
        }, pollMs);
      } else stop();
      for (const listener of listeners) listener(state);
      return true;
    },
    async refresh() {
      const stamp = ++issued;
      const next = await api.state();
      if (next !== null) store.accept(stamp, next);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      disposed = true;
      stop();
      listeners.clear();
    },
  };
  return store;
}

export function useCsvImportState(store: CsvImportStore): CsvImportState | null {
  const [state, setState] = useState(store.get());
  useEffect(() => {
    setState(store.get());
    return store.subscribe(setState);
  }, [store]);
  return state;
}

/**
 * 読み上げる短い文。始めたとき、選択待ちが出たとき、終わったときだけ変える(1ファイルごとには変えない)。
 * 最初に見た様子では、文を出さない(開き直したときに読み上げないため)
 */
export function useCsvAnnouncement(state: CsvImportState | null): string {
  const [text, setText] = useState("");
  const previous = useRef<CsvImportState | null>(null);
  useEffect(() => {
    if (state === null) return;
    const before = previous.current;
    previous.current = state;
    if (before === null) return;
    if (state.running && !before.running) {
      setText(`CSV の取り込みを始めました(${String(state.total)}件)`);
    } else if (!state.running && before.running) {
      setText(
        state.waiting > 0
          ? `CSV の取り込みが終わりました。選択待ちが${String(state.waiting)}件あります`
          : "CSV の取り込みが終わりました",
      );
    } else if (state.waiting > before.waiting) {
      setText(`選択待ちが${String(state.waiting)}件あります`);
    }
  }, [state]);
  return text;
}
