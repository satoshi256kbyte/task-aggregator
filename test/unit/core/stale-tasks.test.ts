import { describe, expect, it } from "vitest";
import { isStaleDays, selectStaleTasks, staleCutoff } from "../../../src/core/stale-tasks";
import type { StaleCandidate } from "../../../src/core/stale-tasks";

const task = (id: string, over: Partial<StaleCandidate> = {}): StaleCandidate => ({
  id,
  kind: "issue",
  closed: true,
  closedAt: "2020-01-01",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

describe("isStaleDays(docs/機能-古い課題の削除.md)", () => {
  it("1〜3650の整数だけ", () => {
    for (const ok of [1, 365, 3650]) expect(isStaleDays(ok)).toBe(true);
    for (const bad of [0, -1, 3651, 1.5, Number.NaN, "365", null, undefined]) {
      expect(isStaleDays(bad)).toBe(false);
    }
  });
});

describe("staleCutoff", () => {
  it("今日から日数をさかのぼる(UTC)", () => {
    expect(staleCutoff("2027-01-01", 1)).toBe("2026-12-31");
    expect(staleCutoff("2027-01-01", 365)).toBe("2026-01-01");
  });
});

describe("selectStaleTasks", () => {
  it("完了日が境の日付ちょうどなら対象、1日新しければ対象外", () => {
    const tasks = [task("a", { closedAt: "2026-12-31" }), task("b", { closedAt: "2027-01-01" })];
    expect(selectStaleTasks(tasks, "2027-01-01", 1)).toEqual(["a"]);
  });

  it("開いている課題は、どれだけ古くても入れない", () => {
    expect(selectStaleTasks([task("a", { closed: false })], "2027-01-01", 1)).toEqual([]);
  });

  it("課題で完了日がないときは、最後に更新された日で決める", () => {
    const tasks = [
      task("old", { closedAt: null, updatedAt: "2020-05-05T10:00:00Z" }),
      task("new", { closedAt: null, updatedAt: "2026-12-30T10:00:00Z" }),
    ];
    expect(selectStaleTasks(tasks, "2027-01-01", 30)).toEqual(["old"]);
  });

  it("完了日があれば、最後に更新された日にかかわらず完了日で決める", () => {
    const tasks = [task("a", { closedAt: "2020-01-01", updatedAt: "2026-12-31T00:00:00Z" })];
    expect(selectStaleTasks(tasks, "2027-01-01", 30)).toEqual(["a"]);
  });

  it("PR と MR は、最後に更新された日で決める", () => {
    const tasks = [
      task("pr", {
        kind: "pull_request",
        closedAt: "2026-12-31",
        updatedAt: "2020-01-01T00:00:00Z",
      }),
      task("mr", { kind: "merge_request", closedAt: null, updatedAt: "2026-12-31T00:00:00Z" }),
    ];
    expect(selectStaleTasks(tasks, "2027-01-01", 30)).toEqual(["pr"]);
  });

  it("日付が読めない完了済みは、対象にしない", () => {
    expect(
      selectStaleTasks([task("a", { closedAt: null, updatedAt: "不明" })], "2027-01-01", 1),
    ).toEqual([]);
  });
});
