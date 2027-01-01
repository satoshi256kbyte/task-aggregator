import { describe, expect, it } from "vitest";
import { RefreshJob } from "../../../src/server/refresh-job";
import type { RefreshWork } from "../../../src/server/refresh-job";

/** 外から進める処理。取得元を1つずつ終わらせ、最後に結果を返す */
function controlled(total: number) {
  let tick: () => void = () => undefined;
  let finish: (value: {
    changed: boolean;
    failed: { sourceKey: string; kind: "auth" }[];
  }) => void = () => undefined;
  let fail: (error: unknown) => void = () => undefined;
  const work: RefreshWork = {
    total,
    run: (progress) => {
      tick = progress;
      return new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
    },
  };
  return {
    work,
    tick: () => {
      tick();
    },
    finish: (changed: boolean, failed: { sourceKey: string; kind: "auth" }[] = []) => {
      finish({ changed, failed });
    },
    fail: (error: unknown) => {
      fail(error);
    },
  };
}

const NOW = new Date("2026-12-26T01:02:03Z");
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("RefreshJob(research R6、docs/画面構成.md「更新の様子の中身」)", () => {
  it("始める前は、更新中でなく、終わった時刻もない", () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 7 });
    expect(job.status()).toEqual({
      running: false,
      done: 0,
      total: 0,
      generation: 7,
      finishedAt: null,
      failed: [],
    });
  });

  it("始めるとすぐに更新中になり、取得元が終わるたびに done が増える", async () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 0 });
    const c = controlled(3);
    expect(job.start(c.work)).toBe(true);
    expect(job.status()).toMatchObject({ running: true, done: 0, total: 3 });
    c.tick();
    c.tick();
    expect(job.status().done).toBe(2);
    c.finish(false);
    await settle();
    expect(job.status()).toMatchObject({ running: false, done: 2, total: 3 });
  });

  it("更新中は、2回目を断り、前の処理はそのまま進む", async () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 0 });
    const first = controlled(1);
    const second = controlled(1);
    job.start(first.work);
    expect(job.start(second.work)).toBe(false);
    first.finish(false);
    await settle();
    expect(job.start(second.work)).toBe(true);
  });

  it("課題が変わったときだけ generation を増やし、終わった時刻と失敗を残す", async () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 10 });
    const same = controlled(1);
    job.start(same.work);
    same.finish(false, [{ sourceKey: "a", kind: "auth" }]);
    await settle();
    expect(job.status()).toMatchObject({
      generation: 10,
      finishedAt: "2026-12-26T01:02:03.000Z",
      failed: [{ sourceKey: "a", kind: "auth" }],
    });
    const changed = controlled(1);
    job.start(changed.work);
    expect(job.status().failed).toEqual([]);
    changed.finish(true);
    await settle();
    expect(job.status()).toMatchObject({ generation: 11, failed: [] });
  });

  it("処理が例外で終わっても、更新中を外し、例外の文は残さない", async () => {
    const logged: unknown[] = [];
    const job = new RefreshJob({
      now: () => NOW,
      initialGeneration: 0,
      onUnexpected: (error) => logged.push(error),
    });
    const c = controlled(2);
    job.start(c.work);
    c.fail(new Error("token=secret"));
    await settle();
    expect(job.status()).toMatchObject({ running: false, generation: 0 });
    expect(JSON.stringify(job.status())).not.toContain("secret");
    expect(logged).toHaveLength(1);
    expect(job.start(controlled(1).work)).toBe(true);
  });

  it("whenIdle は、いまの処理が終わると解決する", async () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 0 });
    await job.whenIdle();
    const c = controlled(1);
    job.start(c.work);
    let idle = false;
    void job.whenIdle().then(() => {
      idle = true;
    });
    await settle();
    expect(idle).toBe(false);
    c.finish(false);
    await settle();
    expect(idle).toBe(true);
  });

  it("status は写しを返し、呼び出し側が書き換えても中身は変わらない", () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 0 });
    const status = job.status();
    status.failed.push({ sourceKey: "x", kind: "auth" });
    expect(job.status().failed).toEqual([]);
  });
});

describe("RefreshJob.markChanged(古い課題の削除のあと)", () => {
  it("generation を 1 増やし、ほかは変えない", () => {
    const job = new RefreshJob({ now: () => NOW, initialGeneration: 3 });
    job.markChanged();
    expect(job.status()).toMatchObject({ running: false, generation: 4, finishedAt: null });
  });
});
