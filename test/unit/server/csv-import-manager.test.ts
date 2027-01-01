import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readCache } from "../../../src/db/cache-read";
import { saveSettings } from "../../../src/db/settings-write";
import { CsvImportManager } from "../../../src/server/csv-import";
import { RefreshJob } from "../../../src/server/refresh-job";
import { csvOfKey } from "../../helpers/backlog-csv";
import { makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp;
let clock: number;
let job: RefreshJob;
let manager: CsvImportManager;

beforeEach(() => {
  t = makeApp();
  clock = Date.parse("2027-01-01T00:00:00Z");
  job = new RefreshJob({ now: () => new Date(clock), initialGeneration: 0 });
  manager = new CsvImportManager({
    db: t.db,
    job,
    logger: { info: () => undefined, error: () => undefined, warn: () => undefined } as never,
    now: () => new Date(clock),
    ttlMs: 1000,
  });
  saveSettings(
    t.db,
    {
      projects: [
        { name: "A", sources: ["https://one.backlog.com/projects/SHR"] },
        { name: "B", sources: ["https://two.backlog.com/projects/SHR"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    },
    0,
  );
});

afterEach(() => {
  manager.clear();
  t.close();
});

const upload = (key: string, n: number) => ({
  name: `${key}.csv`,
  modified: Date.parse("2026-06-01T00:00:00Z"),
  bytes: new Uint8Array(csvOfKey(key, [n])),
});

describe("選択待ちを預かる時間", () => {
  it("30分(ここでは1秒)選ばれなければ捨て、選ばれなかったことにする", async () => {
    expect(manager.start([upload("SHR", 1)])).toBe(true);
    await job.whenIdle();
    expect(manager.summary()).toMatchObject({ waiting: 1, running: false });
    clock += 999;
    expect(manager.state().files[0]?.state).toBe("waiting");
    clock += 2;
    const state = manager.state();
    expect(state.files[0]?.state).toBe("expired");
    expect(state.waiting).toBe(0);
    expect(state.done).toBe(1);
    // 捨てたあとに選ぼうとしても、状態に合わない
    const id = "x";
    expect(manager.decide([{ index: 0, action: "target", target: id }]).kind).toBe("invalid");
    // 選択待ちがなくなったので、新しく始められる
    expect(manager.canStart()).toBe(true);
  });

  it("選んだ操作で預かる時間は延びる", async () => {
    manager.start([upload("SHR", 1), upload("QQQ", 1)]);
    await job.whenIdle();
    clock += 900;
    expect(manager.decide([{ index: 1, action: "ignore" }]).kind).toBe("ok");
    clock += 900;
    expect(manager.state().files[0]?.state).toBe("waiting");
  });

  it("古いので取り込まなかった CSV の、やり直しの種も、預かる時間で捨てる", async () => {
    manager.start([upload("SHR", 1)]);
    await job.whenIdle();
    const id = manager.state().files[0]?.candidates?.[0]?.id ?? "";
    manager.decide([{ index: 0, action: "target", target: id }]);
    expect(readCache(t.db).sources["backlog:one.backlog.com/projects/SHR"]).toBeDefined();
    manager.start([{ ...upload("SHR", 2), modified: Date.parse("2025-01-01T00:00:00Z") }]);
    await job.whenIdle();
    const waiting = manager.state().files[0];
    expect(waiting?.state).toBe("waiting");
    const id2 = waiting?.candidates?.[0]?.id ?? "";
    expect(manager.decide([{ index: 0, action: "target", target: id2 }]).kind).toBe("ok");
    expect(manager.state().files[0]).toMatchObject({ state: "older", forceable: true });
    clock += 1001;
    const after = manager.state().files[0];
    expect(after?.state).toBe("older");
    expect(after?.forceable).toBeUndefined();
    expect(manager.decide([{ index: 0, action: "force" }]).kind).toBe("invalid");
  });
});
