// 更新の様子(GET /api/refresh)を、画面で1か所だけが問い合わせて持つ。
// 応答の着く順は問い合わせた順と限らず、古い応答が新しい状態を上書きできるため、
// 問い合わせを出した順に番号を振り、すでに反映した番号より前の応答は捨てる。
import { useEffect, useState } from "preact/hooks";
import type { RefreshStatus } from "../core/messages";

/** 更新の様子を問い合わせる間隔(ミリ秒) */
export const REFRESH_POLL_MS = 2000;

export interface RefreshStatusStore {
  get: () => RefreshStatus | null;
  /** 応答を待つ問い合わせを出す前に取る番号 */
  stamp: () => number;
  /** 番号が、すでに反映した番号より新しいときだけ反映する。反映したかを返す */
  accept: (stamp: number, status: RefreshStatus) => boolean;
  subscribe: (listener: (status: RefreshStatus) => void) => () => void;
  /** 更新中のあいだだけ問い合わせる時計を止める */
  dispose: () => void;
}

export function createRefreshStatusStore(
  query: () => Promise<RefreshStatus | null>,
  pollMs: number,
): RefreshStatusStore {
  let issued = 0;
  let applied = 0;
  let current: RefreshStatus | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  const listeners = new Set<(status: RefreshStatus) => void>();

  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };
  const poll = () => {
    const stamp = ++issued;
    void query().then((next) => {
      if (next !== null) store.accept(stamp, next);
    });
  };
  const store: RefreshStatusStore = {
    get: () => current,
    stamp: () => ++issued,
    accept(stamp, status) {
      if (disposed || stamp <= applied) return false;
      applied = stamp;
      current = status;
      if (status.running) timer ??= setInterval(poll, pollMs);
      else stop();
      for (const listener of listeners) listener(status);
      return true;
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

/** store の最新の状態を読む。反映のたびに描き直す */
export function useRefreshStatus(store: RefreshStatusStore): RefreshStatus | null {
  const [status, setStatus] = useState(store.get());
  useEffect(() => {
    setStatus(store.get());
    return store.subscribe(setStatus);
  }, [store]);
  return status;
}
