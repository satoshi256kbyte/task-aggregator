// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readSearchHistory,
  SEARCH_HISTORY_KEY,
  writeSearchHistory,
} from "../../../src/web/search-history-store";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

const entries = [{ match: "all" as const, keywords: [{ kind: "tag" as const, value: "重要" }] }];

describe("検索の履歴の localStorage", () => {
  it("キーは task-aggregator.search-history で、書いて読み直せ、空にすると消す", () => {
    writeSearchHistory(entries);
    expect(window.localStorage.getItem(SEARCH_HISTORY_KEY)).toContain("重要");
    expect(SEARCH_HISTORY_KEY).toBe("task-aggregator.search-history");
    expect(readSearchHistory()).toEqual(entries);
    writeSearchHistory([]);
    expect(window.localStorage.getItem(SEARCH_HISTORY_KEY)).toBeNull();
  });

  it("壊れた値は空として読み、使えない(null や例外)ときは、書かず、例外も出さない", () => {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, "{壊れている");
    expect(readSearchHistory()).toEqual([]);
    expect(readSearchHistory(null)).toEqual([]);
    expect(() => {
      writeSearchHistory(entries, null);
    }).not.toThrow();
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    expect(readSearchHistory(broken)).toEqual([]);
    expect(() => {
      writeSearchHistory(entries, broken);
      writeSearchHistory([], broken);
    }).not.toThrow();
  });
});
