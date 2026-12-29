import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { buildAssigneeIndex, choiceFor } from "../../src/core/assignee";
import { collectSpellings, parseHandoff, serializeHandoff } from "../../src/core/name-matching";

const spellingArb = fc.constantFrom("a", "A", "a-", "b", "山田 太郎", "t.yamada", "<b>");
const choiceArb = fc.record({
  displayName: fc.constantFrom("x", "y", "z"),
  spellings: fc.uniqueArray(spellingArb, { minLength: 1, maxLength: 4 }),
});

test.prop([fc.array(choiceArb, { maxLength: 6 }), fc.nat(5)])(
  "選ぶ順や、同じ選択肢の重複に左右されず、表記の集合は同じになる",
  (choices, rotate) => {
    const turned = [...choices.slice(rotate % (choices.length || 1)), ...choices];
    const base = new Set(collectSpellings(choices));
    const other = collectSpellings([...turned].reverse());
    expect(new Set(other)).toEqual(base);
    expect(other.length).toBe(base.size);
  },
);

test.prop([
  fc.uniqueArray(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 5 }),
])("書いた受け渡しデータは、読み戻すと同じになる", (spellings) => {
  const handoff = { version: 1 as const, kind: "assignee" as const, spellings };
  expect(parseHandoff(serializeHandoff(handoff))).toEqual({ kind: "ok", handoff });
});

test.prop([
  fc.array(fc.tuple(spellingArb, fc.constantFrom("github" as const, "backlog" as const)), {
    minLength: 1,
    maxLength: 8,
  }),
  fc.nat(7),
])("課題の並び順が変わっても、表示名ごとの表記の集合は同じになる", (pairs, rotate) => {
  const entries = pairs.map(([assignee, service]) => ({ assignee, service }));
  const turned = [
    ...entries.slice(rotate % entries.length),
    ...entries.slice(0, rotate % entries.length),
  ];
  const a = buildAssigneeIndex(entries, []);
  const b = buildAssigneeIndex(turned, []);
  for (const { assignee } of entries) {
    const x = choiceFor(a, assignee);
    const y = choiceFor(b, assignee);
    expect(new Set(y?.spellings)).toEqual(new Set(x?.spellings));
  }
});
