import { fc, test } from "@fast-check/vitest";
import { describe, expect, vi } from "vitest";
import type { RefreshStatus } from "../../src/core/messages";
import { createRefreshStatusStore } from "../../src/web/refresh-status";

const status = (id: number, running: boolean): RefreshStatus => ({
  running,
  done: id,
  total: 100,
  generation: 1,
  finishedAt: null,
  failed: [],
});

describe("更新の様子の持ち主(refresh-project-tasks/refresh-in-background)", () => {
  test.prop([
    fc.array(fc.record({ running: fc.boolean(), arrival: fc.double({ noNaN: true }) }), {
      minLength: 1,
      maxLength: 12,
    }),
  ])("応答がどの順で着いても、残るのは、いちばん新しい問い合わせの応答になる", (answers) => {
    const store = createRefreshStatusStore(() => Promise.resolve(null), 1000);
    const stamped = answers.map((answer, i) => ({ ...answer, i, stamp: store.stamp() }));
    // 着く順は、arrival の小さい順
    for (const answer of [...stamped].sort((x, y) => x.arrival - y.arrival)) {
      store.accept(answer.stamp, status(answer.i, answer.running));
    }
    expect(store.get()?.done).toBe(answers.length - 1);
    store.dispose();
  });

  test.prop([fc.integer({ min: 1, max: 20 })])(
    "反映した番号より前の応答は捨て、同じ番号を2度は反映しない",
    (n) => {
      const store = createRefreshStatusStore(() => Promise.resolve(null), 1000);
      const stamps = Array.from({ length: n }, () => store.stamp());
      const last = stamps[n - 1] as number;
      expect(store.accept(last, status(1, false))).toBe(true);
      expect(store.accept(last, status(2, true))).toBe(false);
      for (const stamp of stamps.slice(0, -1)) {
        expect(store.accept(stamp, status(3, true))).toBe(false);
      }
      expect(store.get()?.done).toBe(1);
      store.dispose();
    },
  );

  test.prop([fc.integer({ min: 1, max: 6 })])(
    "更新中のあいだだけ問い合わせ、終わったと分かれば止まる",
    (rounds) => {
      vi.useFakeTimers();
      try {
        let calls = 0;
        const store = createRefreshStatusStore(() => {
          calls += 1;
          return Promise.resolve(null);
        }, 1000);
        vi.advanceTimersByTime(5000);
        expect(calls).toBe(0);
        store.accept(store.stamp(), status(0, true));
        vi.advanceTimersByTime(1000 * rounds);
        expect(calls).toBe(rounds);
        store.accept(store.stamp(), status(1, false));
        vi.advanceTimersByTime(5000);
        expect(calls).toBe(rounds);
        store.dispose();
      } finally {
        vi.useRealTimers();
      }
    },
  );
});
