import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { matchesKeywords, suggestions } from "../../src/core/search";
import type { Keyword, Searchable } from "../../src/core/search";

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
