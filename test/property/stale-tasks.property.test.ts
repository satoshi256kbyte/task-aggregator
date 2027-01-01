import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { selectStaleTasks } from "../../src/core/stale-tasks";
import type { StaleCandidate } from "../../src/core/stale-tasks";
import { dateArb } from "../helpers/arbitraries";

const candidate = fc.record({
  id: fc.uuid(),
  kind: fc.constantFrom("issue", "pull_request", "merge_request"),
  closed: fc.boolean(),
  closedAt: fc.option(dateArb, { nil: null }),
  updatedAt: dateArb.map((d) => `${d}T00:00:00Z`),
}) as fc.Arbitrary<StaleCandidate>;
const tasks = fc.array(candidate, { maxLength: 30 });
const days = fc.integer({ min: 1, max: 3650 });
const TODAY = "2027-01-01";

describe("古い課題の選び方の性質(docs/品質.md)", () => {
  it("結果に、開いている課題は入らない", () => {
    void fc.assert(
      fc.property(tasks, days, (list, n) => {
        const open = new Set(list.filter((t) => !t.closed).map((t) => t.id));
        for (const id of selectStaleTasks(list, TODAY, n)) expect(open.has(id)).toBe(false);
      }),
    );
  });

  it("日数を増やすと結果は増えず、入力の部分集合で、順番を入れ替えても集まりは同じ", () => {
    void fc.assert(
      fc.property(tasks, days, days, (list, a, b) => {
        const [short, long] = a <= b ? [a, b] : [b, a];
        const few = new Set(selectStaleTasks(list, TODAY, long));
        const many = selectStaleTasks(list, TODAY, short);
        for (const id of few) expect(many).toContain(id);
        const all = new Set(list.map((t) => t.id));
        for (const id of many) expect(all.has(id)).toBe(true);
        const reversed = selectStaleTasks([...list].reverse(), TODAY, short);
        expect([...reversed].sort()).toEqual([...many].sort());
      }),
    );
  });

  it("完了日がある課題は更新日に関わらず完了日で決まり、ない課題は更新日で決まる", () => {
    void fc.assert(
      fc.property(candidate, dateArb, days, (t, other, n) => {
        const issue: StaleCandidate = { ...t, kind: "issue", closed: true };
        const a = selectStaleTasks([{ ...issue, updatedAt: `${other}T00:00:00Z` }], TODAY, n);
        const b = selectStaleTasks([issue], TODAY, n);
        if (issue.closedAt !== null) expect(a).toEqual(b);
        const none = { ...issue, closedAt: null };
        const byUpdated = selectStaleTasks([none], TODAY, n);
        const viaClosed = selectStaleTasks([{ ...none, closedAt: issue.updatedAt }], TODAY, n);
        expect(byUpdated).toEqual(viaClosed);
      }),
    );
  });
});
