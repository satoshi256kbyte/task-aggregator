import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { matchesKeywords, removeKeywordAt, suggestions } from "../../src/core/search";
import type { Keyword, MatchMode, Searchable } from "../../src/core/search";

const valueArb = fc.constantFrom("a", "B", "b", "c1", "C2", "山田");
const taskArb: fc.Arbitrary<Searchable> = fc.record({
  assigneeNames: fc.uniqueArray(valueArb, { maxLength: 3 }),
  milestones: fc.uniqueArray(valueArb, { maxLength: 2 }),
  tags: fc.uniqueArray(valueArb, { maxLength: 3 }),
});
const keywordArb: fc.Arbitrary<Keyword> = fc.record({
  kind: fc.constantFrom("assignee" as const, "milestone" as const, "tag" as const),
  value: valueArb,
});

test.prop([
  fc.array(taskArb, { maxLength: 10 }),
  fc.array(keywordArb, { maxLength: 4 }),
  keywordArb,
])(
  "キーワードを足すと、当てはまる課題は増えないか、同じ種類のキーワードなら減らない",
  (tasks, keywords, extra) => {
    const before = tasks.filter((task) => matchesKeywords(task, keywords));
    const after = tasks.filter((task) => matchesKeywords(task, [...keywords, extra]));
    const sameKind = keywords.some((k) => k.kind === extra.kind);
    if (sameKind) expect(after.length).toBeGreaterThanOrEqual(before.length);
    else expect(after.every((task) => before.includes(task))).toBe(true);
  },
);

test.prop([fc.array(taskArb, { maxLength: 10 }), fc.constantFrom("a", "b", "c", "山")])(
  "候補を1つ選ぶと、その値を持つ課題が1件以上当てはまる",
  (tasks, text) => {
    for (const keyword of suggestions(tasks, text)) {
      expect(tasks.some((task) => matchesKeywords(task, [keyword]))).toBe(true);
    }
  },
);

test.prop([fc.array(taskArb, { maxLength: 10 }), fc.array(keywordArb, { maxLength: 4 })])(
  "同じ入力で、all の結果 ⊆ by-kind の結果 ⊆ any の結果。キーワードがなければ3つとも入力と同じ",
  (tasks, keywords) => {
    const of = (match: MatchMode) => tasks.filter((task) => matchesKeywords(task, keywords, match));
    const all = of("all");
    const byKind = of("by-kind");
    const any = of("any");
    expect(all.every((task) => byKind.includes(task))).toBe(true);
    expect(byKind.every((task) => any.includes(task))).toBe(true);
    expect(of("by-kind")).toEqual(tasks.filter((task) => matchesKeywords(task, keywords)));
    if (keywords.length === 0) {
      expect(all).toEqual(tasks);
      expect(any).toEqual(tasks);
    }
  },
);

test.prop([
  fc.array(taskArb, { maxLength: 10 }),
  fc.array(keywordArb, { maxLength: 4 }),
  keywordArb,
])("キーワードを足すと、all の結果は増えず、any の結果は減らない", (tasks, keywords, extra) => {
  const count = (kw: Keyword[], match: MatchMode) =>
    tasks.filter((task) => matchesKeywords(task, kw, match)).length;
  expect(count([...keywords, extra], "all")).toBeLessThanOrEqual(count(keywords, "all"));
  if (keywords.length > 0) {
    expect(count([...keywords, extra], "any")).toBeGreaterThanOrEqual(count(keywords, "any"));
  }
});

test.prop([
  fc.array(taskArb, { maxLength: 10 }),
  fc.array(keywordArb, { maxLength: 4 }),
  fc.constantFrom("by-kind" as const, "all" as const, "any" as const),
])("キーワードの順番を入れ替えても、結果の集まりは同じ", (tasks, keywords, match) => {
  const reversed = [...keywords].reverse();
  expect(tasks.filter((task) => matchesKeywords(task, reversed, match))).toEqual(
    tasks.filter((task) => matchesKeywords(task, keywords, match)),
  );
});

test.prop([fc.array(keywordArb, { minLength: 1, maxLength: 6 }), fc.nat(10)])(
  "札を1つ外した並びは、外した1つを除いた元の並びと同じ",
  (keywords, at) => {
    const index = at % keywords.length;
    const result = removeKeywordAt(keywords, index);
    expect(result).toHaveLength(keywords.length - 1);
    expect(result).toEqual([...keywords.slice(0, index), ...keywords.slice(index + 1)]);
  },
);
