import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import {
  entryKey,
  HISTORY_MAX_ENTRIES,
  parseHistory,
  recordHistory,
  serializeHistory,
} from "../../src/core/search-history";
import type { HistoryEntry } from "../../src/core/search-history";
import type { Keyword, MatchMode } from "../../src/core/search";

const valueArb = fc.oneof(
  fc.constantFrom("a", "B", "b", "山田", '"引用"', "行\n替え", "😀", "<b>"),
  fc.string({ minLength: 1, maxLength: 6 }),
);
const keywordArb: fc.Arbitrary<Keyword> = fc.record({
  kind: fc.constantFrom("assignee" as const, "milestone" as const, "tag" as const),
  value: valueArb,
});
const matchArb = fc.constantFrom<MatchMode>("by-kind", "all", "any");
const listArb = fc.array(keywordArb, { minLength: 1, maxLength: 5 });

function valid(entries: readonly HistoryEntry[]): boolean {
  return entries.every((entry) => {
    const counts = new Map<string, number>();
    for (const k of entry.keywords) counts.set(k.kind, (counts.get(k.kind) ?? 0) + 1);
    return (
      entry.keywords.length >= 1 &&
      [...counts.values()].every((n) => n <= 10) &&
      entry.keywords.every((k) => k.value.length >= 1 && k.value.length <= 100)
    );
  });
}

test.prop([fc.oneof(fc.string(), fc.json(), fc.constant(null))])(
  "どんな文字列を読んでも、結果は検査を通った行だけで、20件以内",
  (text) => {
    const entries = parseHistory(text);
    expect(entries.length).toBeLessThanOrEqual(HISTORY_MAX_ENTRIES);
    expect(valid(entries)).toBe(true);
  },
);

test.prop([fc.array(fc.tuple(matchArb, listArb), { maxLength: 30 }), fc.tuple(matchArb, listArb)])(
  "記録したあとの履歴は20件以内で、先頭は記録した条件。同じ条件は1件にまとまる",
  (rows, last) => {
    let history: HistoryEntry[] = [];
    for (const [match, keywords] of rows) history = recordHistory(history, match, keywords);
    const next = recordHistory(history, last[0], last[1]);
    expect(next.length).toBeLessThanOrEqual(HISTORY_MAX_ENTRIES);
    expect(next[0]?.match).toBe(last[0]);
    const keys = next.map(entryKey);
    expect(new Set(keys).size).toBe(keys.length);
    const reversed = recordHistory(next, last[0], [...last[1]].reverse());
    expect(reversed.map(entryKey)).toEqual(keys);
  },
);

test.prop([fc.array(fc.tuple(matchArb, listArb), { maxLength: 20 })])(
  "記録した履歴を書いて読み直すと、どんな文字の値でも同じ値に戻る",
  (rows) => {
    let history: HistoryEntry[] = [];
    for (const [match, keywords] of rows) history = recordHistory(history, match, keywords);
    expect(parseHistory(serializeHistory(history))).toEqual(history);
  },
);

test.prop([fc.tuple(matchArb, listArb)])(
  "記録した履歴の値は、札にした値だけで、入力の途中の文字を含まない",
  ([match, keywords]) => {
    const text = serializeHistory(recordHistory([], match, keywords));
    const values = new Set(keywords.map((k) => k.value));
    for (const row of (JSON.parse(text) as { entries: HistoryEntry[] }).entries) {
      for (const k of row.keywords) expect(values.has(k.value)).toBe(true);
    }
  },
);
