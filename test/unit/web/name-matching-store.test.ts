import { describe, expect, it } from "vitest";
import { NAME_MATCHING_STORAGE_KEY } from "../../../src/core/name-matching";
import type { NameMatchingHandoff } from "../../../src/core/name-matching";
import { consumeHandoff, writeHandoff } from "../../../src/web/name-matching-store";
import type { HandoffStore } from "../../../src/web/name-matching-store";

function memory(over: Partial<HandoffStore> = {}): {
  store: HandoffStore;
  data: Map<string, string>;
} {
  const data = new Map<string, string>();
  const store: HandoffStore = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    ...over,
  };
  return { store, data };
}

const handoff: NameMatchingHandoff = { version: 1, kind: "assignee", spellings: ["a", "<b>"] };

describe("名寄せの受け渡しの読み書き(sessionStorage)", () => {
  it("書いたものを1回だけ読め、読んだあとは残らない", () => {
    const { store, data } = memory();
    expect(writeHandoff(store, handoff)).toBe(true);
    expect(consumeHandoff(store)).toEqual({ kind: "ok", handoff });
    expect(data.size).toBe(0);
    expect(consumeHandoff(store)).toEqual({ kind: "none" });
  });

  it("書けなければ false", () => {
    const { store } = memory({
      setItem: () => {
        throw new Error("quota");
      },
    });
    expect(writeHandoff(store, handoff)).toBe(false);
    expect(writeHandoff(null, handoff)).toBe(false);
  });

  it("形の違う値は invalid で、残さない", () => {
    const { store, data } = memory();
    data.set(NAME_MATCHING_STORAGE_KEY, '{"version":9}');
    expect(consumeHandoff(store)).toEqual({ kind: "invalid" });
    expect(data.size).toBe(0);
  });

  it("読めない環境では invalid。使えない環境(null)では none", () => {
    const { store } = memory({
      getItem: () => {
        throw new Error("denied");
      },
    });
    expect(consumeHandoff(store)).toEqual({ kind: "invalid" });
    expect(consumeHandoff(null)).toEqual({ kind: "none" });
  });

  it("消せなくても、読んだ結果は返す", () => {
    const { store, data } = memory({
      removeItem: () => {
        throw new Error("denied");
      },
    });
    data.set(NAME_MATCHING_STORAGE_KEY, JSON.stringify(handoff));
    expect(consumeHandoff(store)).toEqual({ kind: "ok", handoff });
  });
});
