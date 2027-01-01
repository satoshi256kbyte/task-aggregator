// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CsvImportState } from "../../../../src/core/messages";
import { CSV_IMPORT_STORAGE_KEY } from "../../../../src/core/csv-import-handoff";
import { consumeCsvHandoff, writeCsvHandoff } from "../../../../src/web/csv-import-store";
import type { CsvImportApi } from "../../../../src/web/csv-import/api";
import { createCsvImportStore, useCsvAnnouncement } from "../../../../src/web/csv-import/store";
import { idle } from "./idle";

const api = (states: (CsvImportState | null)[]): CsvImportApi => ({
  state: () => Promise.resolve(states.shift() ?? null),
  start: () => Promise.reject(new Error("x")),
  decide: () => Promise.reject(new Error("x")),
  close: () => Promise.resolve(null),
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CSV の取り込みの様子の store", () => {
  it("進んでいる間だけ問い合わせ、終わったら止める", async () => {
    vi.useFakeTimers();
    const running = { ...idle, running: true, total: 2 };
    const query = vi.fn();
    const store = createCsvImportStore(
      {
        ...api([]),
        state: () => {
          query();
          return Promise.resolve(query.mock.calls.length < 3 ? running : idle);
        },
      },
      1000,
    );
    await store.refresh();
    expect(store.get()?.running).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.get()?.running).toBe(false);
    const calls = query.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(query.mock.calls.length).toBe(calls);
    store.dispose();
  });

  it("古い番号の応答は捨て、読めなかったときは前のまま", async () => {
    const store = createCsvImportStore(api([null]), 1000);
    const old = store.stamp();
    const next = store.stamp();
    expect(store.accept(next, { ...idle, total: 1 })).toBe(true);
    expect(store.accept(old, idle)).toBe(false);
    await store.refresh();
    expect(store.get()?.total).toBe(1);
    const seen: number[] = [];
    const off = store.subscribe((s) => seen.push(s.total));
    store.accept(store.stamp(), { ...idle, total: 2 });
    off();
    store.accept(store.stamp(), { ...idle, total: 3 });
    expect(seen).toEqual([2]);
    store.dispose();
    expect(store.accept(store.stamp(), idle)).toBe(false);
  });
});

describe("読み上げる文", () => {
  async function run(states: CsvImportState[]): Promise<string[]> {
    const host = document.createElement("div");
    document.body.append(host);
    const texts: string[] = [];
    function Probe({ state }: { state: CsvImportState }) {
      const text = useCsvAnnouncement(state);
      texts.push(text);
      return <p>{text}</p>;
    }
    for (const state of states) {
      await act(() => {
        render(<Probe state={state} />, host);
      });
    }
    await act(() => {
      render(null, host);
    });
    host.remove();
    return texts;
  }

  it("始めたとき、選択待ちが出たとき、終わったときだけ変わる。最初は出さない", async () => {
    const running = { ...idle, running: true, total: 3 };
    const first = await run([running, { ...running, done: 1 }, { ...running, done: 2 }]);
    expect(new Set(first)).toEqual(new Set([""]));
    const started = await run([idle, running, { ...running, done: 2 }]);
    expect(started.at(-1)).toBe("CSV の取り込みを始めました(3件)");
    const finished = await run([running, { ...idle, total: 3, done: 3 }]);
    expect(finished.at(-1)).toBe("CSV の取り込みが終わりました");
    const finishedWaiting = await run([running, { ...idle, total: 3, done: 2, waiting: 1 }]);
    expect(finishedWaiting.at(-1)).toBe("CSV の取り込みが終わりました。選択待ちが1件あります");
    const waiting = await run([idle, { ...idle, total: 1, waiting: 1 }]);
    expect(waiting.at(-1)).toBe("選択待ちが1件あります");
  });
});

describe("案件の追加への一時データの保存", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      data,
      store: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      },
    };
  };
  const handoff = { version: 1 as const, kind: "csv-import" as const, key: "A" };
  it("1回だけ読め、読んだら消える", () => {
    const { store, data } = memory();
    expect(writeCsvHandoff(store, handoff)).toBe(true);
    expect(data.has(CSV_IMPORT_STORAGE_KEY)).toBe(true);
    expect(consumeCsvHandoff(store)).toMatchObject({ kind: "ok" });
    expect(consumeCsvHandoff(store)).toEqual({ kind: "none" });
  });
  it("使えないストレージと壊れた値", () => {
    expect(writeCsvHandoff(null, handoff)).toBe(false);
    expect(consumeCsvHandoff(null)).toEqual({ kind: "none" });
    const fail = () => {
      throw new Error("x");
    };
    const broken = { getItem: fail, setItem: fail, removeItem: fail };
    expect(writeCsvHandoff(broken, handoff)).toBe(false);
    expect(consumeCsvHandoff(broken)).toEqual({ kind: "invalid" });
    const { store, data } = memory();
    data.set(CSV_IMPORT_STORAGE_KEY, "{");
    expect(consumeCsvHandoff(store)).toEqual({ kind: "invalid" });
    const stuck = { ...memory().store, removeItem: fail };
    stuck.setItem(CSV_IMPORT_STORAGE_KEY, JSON.stringify(handoff));
    expect(consumeCsvHandoff(stuck)).toMatchObject({ kind: "ok" });
  });
});
