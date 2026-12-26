import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createShutdown } from "../../../src/server/shutdown";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function deps(overrides: { closeServer?: () => Promise<void> } = {}) {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      closeServer:
        overrides.closeServer ??
        (() => {
          calls.push("server.close");
          return Promise.resolve();
        }),
      db: {
        pragma: (sql: string) => {
          calls.push(`pragma ${sql}`);
          return undefined;
        },
        close: () => {
          calls.push("db.close");
        },
      },
      timeoutMs: 10_000,
      log: (message: string) => {
        calls.push(`log ${message}`);
      },
    },
  };
}

describe("停止の手順", () => {
  it("サーバーを止め、WAL を畳み、DB を閉じて、終了コード 0", async () => {
    const { calls, deps: d } = deps();
    expect(await createShutdown(d)()).toBe(0);
    expect(calls).toEqual(["server.close", "pragma wal_checkpoint(TRUNCATE)", "db.close"]);
  });

  it("信号が2回来ても、手順は1回だけ", async () => {
    const { calls, deps: d } = deps();
    const shutdown = createShutdown(d);
    const codes = await Promise.all([shutdown(), shutdown()]);
    expect(codes).toEqual([0, 0]);
    expect(calls.filter((c) => c === "db.close")).toHaveLength(1);
  });

  it("時間内に閉じなければ、終了コード 1", async () => {
    const { calls, deps: d } = deps({ closeServer: () => new Promise<void>(() => undefined) });
    const pending = createShutdown(d)();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pending).toBe(1);
    expect(calls).not.toContain("db.close");
    expect(calls.some((c) => c.startsWith("log "))).toBe(true);
  });

  it("手順が失敗したら、終了コード 1 で、例外の文は出さない", async () => {
    const { calls, deps: d } = deps({
      closeServer: () => Promise.reject(new Error("secret-detail")),
    });
    expect(await createShutdown(d)()).toBe(1);
    expect(calls.join("\n")).not.toContain("secret-detail");
  });
});
