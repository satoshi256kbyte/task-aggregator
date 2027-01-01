import { describe, expect, it } from "vitest";
import {
  cleanEntry,
  entryKey,
  historyFor,
  historyLabel,
  parseHistory,
  recordHistory,
  removeHistoryAt,
  restoreHistory,
  serializeHistory,
} from "../../../src/core/search-history";
import type { HistoryEntry } from "../../../src/core/search-history";
import type { Keyword } from "../../../src/core/search";

const tag = (value: string): Keyword => ({ kind: "tag", value });
const person = (value: string): Keyword => ({ kind: "assignee", value });
const entry = (match: HistoryEntry["match"], ...keywords: Keyword[]): HistoryEntry => ({
  match,
  keywords,
});

describe("検索の履歴の検査(docs/データ構造.md「検索の履歴」)", () => {
  it("札が1件以上、値が1〜100文字、1つの種類につき10件まで、同じ値は1つにする", () => {
    expect(cleanEntry("all", [])).toBeNull();
    expect(cleanEntry("all", [tag("")])).toBeNull();
    expect(cleanEntry("all", [tag("x".repeat(101))])).toBeNull();
    expect(cleanEntry("all", [tag("x".repeat(100))])).not.toBeNull();
    expect(cleanEntry("x", [tag("a")])).toBeNull();
    expect(cleanEntry("all", [{ kind: "other", value: "a" }])).toBeNull();
    expect(cleanEntry("all", [{ kind: "tag", value: 1 }])).toBeNull();
    expect(cleanEntry("all", ["a"])).toBeNull();
    const eleven = Array.from({ length: 11 }, (_, i) => tag(`t${String(i)}`));
    expect(cleanEntry("any", eleven)).toBeNull();
    expect(cleanEntry("any", eleven.slice(0, 10))).not.toBeNull();
    expect(cleanEntry("any", [tag("A"), tag("a"), person("a")])).toEqual(
      entry("any", tag("A"), person("a")),
    );
  });

  it("読めない文字列、版違い、配列でない entries は空として扱う", () => {
    for (const text of [
      null,
      "",
      "{",
      "[]",
      "null",
      '{"version":2,"entries":[]}',
      '{"version":1,"entries":{}}',
    ]) {
      expect(parseHistory(text)).toEqual([]);
    }
  });

  it("通らない行は捨て、残った行を20件までに切り詰める", () => {
    const good = { match: "all", keywords: [{ kind: "tag", value: "a" }] };
    const rows: unknown[] = [
      null,
      "x",
      { match: "all" },
      { match: "bad", keywords: [{ kind: "tag", value: "a" }] },
      good,
      ...Array.from({ length: 30 }, (_, i) => ({
        match: "any",
        keywords: [{ kind: "tag", value: `t${String(i)}` }],
      })),
    ];
    const parsed = parseHistory(JSON.stringify({ version: 1, entries: rows }));
    expect(parsed).toHaveLength(20);
    expect(parsed[0]).toEqual(entry("all", tag("a")));
  });

  it("書いて読み直すと、引用符、改行、絵文字を含む値も同じに戻る", () => {
    const entries = [entry("any", tag('"引用"\n改行'), person("😀 <b>太字</b>"))];
    expect(parseHistory(serializeHistory(entries))).toEqual(entries);
  });

  it("書き込む形は、版と、match、kind、value だけ", () => {
    const text = serializeHistory([
      { match: "all", keywords: [tag("a")], extra: 1 } as HistoryEntry,
    ]);
    expect(JSON.parse(text)).toEqual({
      version: 1,
      entries: [{ match: "all", keywords: [{ kind: "tag", value: "a" }] }],
    });
  });
});

describe("履歴の記録と消去", () => {
  it("新しい条件を先頭に置く。同じ条件(並びの順と大文字と小文字を問わない)は1件にして先頭へ移す", () => {
    const first = entry("all", tag("a"), person("b"));
    const second = entry("any", tag("c"));
    const history = recordHistory(recordHistory([], first.match, first.keywords), "any", [
      tag("c"),
    ]);
    expect(history).toEqual([second, first]);
    const moved = recordHistory(history, "all", [person("B"), tag("A")]);
    expect(moved).toHaveLength(2);
    expect(moved[0]?.match).toBe("all");
    // 組み合わせ方が違えば、別の条件
    expect(recordHistory(history, "by-kind", [tag("c")])).toHaveLength(3);
    expect(entryKey(first)).toBe(entryKey(entry("all", person("B"), tag("A"))));
  });

  it("札がないか、検査を通らない条件は記録せず、20件を超えたら古いものから捨てる", () => {
    const base = [entry("all", tag("a"))];
    expect(recordHistory(base, "all", [])).toEqual(base);
    expect(recordHistory(base, "all", [tag("")])).toEqual(base);
    let history: HistoryEntry[] = [];
    for (let i = 0; i < 25; i++) history = recordHistory(history, "any", [tag(`t${String(i)}`)]);
    expect(history).toHaveLength(20);
    expect(history[0]?.keywords[0]?.value).toBe("t24");
    expect(history[19]?.keywords[0]?.value).toBe("t5");
  });

  it("1件を消し、元の位置へ戻す。戻すと20件を超えるときは古いものを捨てる", () => {
    const a = entry("all", tag("a"));
    const b = entry("all", tag("b"));
    const c = entry("all", tag("c"));
    const removed = removeHistoryAt([a, b, c], 1);
    expect(removed).toEqual([a, c]);
    expect(restoreHistory(removed, [{ index: 1, entry: b }])).toEqual([a, b, c]);
    expect(
      restoreHistory(
        [],
        [
          { index: 2, entry: a },
          { index: 0, entry: b },
        ],
      ),
    ).toEqual([b, a]);
    const full = Array.from({ length: 20 }, (_, i) => entry("any", tag(`t${String(i)}`)));
    expect(restoreHistory(full, [{ index: 0, entry: a }])).toHaveLength(20);
  });
});

describe("履歴の出し方", () => {
  const entries = Array.from({ length: 12 }, (_, i) => entry("all", tag(`Bug${String(i)}`)));

  it("空の文字では新しい順に10件、文字があれば、札の値にその文字を含むものを5件まで", () => {
    expect(historyFor(entries, "")).toEqual(entries.slice(0, 10));
    expect(historyFor(entries, "  ")).toHaveLength(10);
    expect(historyFor(entries, "BUG")).toEqual(entries.slice(0, 5));
    expect(historyFor(entries, "Bug11")).toEqual([entries[11]]);
    expect(historyFor(entries, "なし")).toEqual([]);
  });

  it("読み上げの名前は、札の種類と値、組み合わせ方", () => {
    expect(historyLabel(entry("all", person("山田 太郎"), tag("重要")))).toBe(
      "担当者: 山田 太郎、タグ: 重要、すべて",
    );
    expect(historyLabel(entry("by-kind", tag("a")))).toBe("タグ: a、標準");
  });
});
