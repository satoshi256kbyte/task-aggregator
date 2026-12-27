import { fc, test } from "@fast-check/vitest";
import { expect } from "vitest";
import { paginate } from "../../src/mcp/cursor";

// docs/品質.md「MCP のページ送り」: どんな件数でも、cursor をたどると、全件が重なりなく、ちょうど1回ずつ出る
test.prop([fc.integer({ min: 0, max: 700 }), fc.integer({ min: 1, max: 200 })])(
  "cursor をたどると、全件がちょうど1回ずつ、元の並びのまま出る",
  (count, limit) => {
    const items = Array.from({ length: count }, (_, i) => i);
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let round = 0; round <= count + 1; round += 1) {
      const page = paginate(items, cursor === undefined ? { limit } : { limit, cursor }, "f", 3);
      expect(page.ok).toBe(true);
      if (!page.ok) return;
      expect(page.items.length).toBeLessThanOrEqual(limit);
      seen.push(...page.items);
      if (page.nextCursor === null) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual(items);
  },
);
