import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { normalizeKeywords } from "../../src/core/saved-search";
import type { Keyword } from "../../src/core/search";

const keywordArb: fc.Arbitrary<Keyword> = fc.record({
  kind: fc.constantFrom("assignee" as const, "milestone" as const, "tag" as const),
  value: fc.string({ minLength: 1, maxLength: 12 }),
});

test.prop([fc.array(keywordArb, { maxLength: 20 })])(
  "正規化しても各キーワードの意味を保つ",
  (keywords) => {
    const normalized = normalizeKeywords(keywords);
    expect(normalized.every((keyword) => keyword.value.length > 0)).toBe(true);
    expect(
      new Set(normalized.map((keyword) => `${keyword.kind}\u0000${keyword.value.toLowerCase()}`))
        .size,
    ).toBe(normalized.length);
  },
);
