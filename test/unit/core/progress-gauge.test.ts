import { describe, expect, it } from "vitest";
import { computeProgressGroups, computeProgressMetrics } from "../../../src/core/progress-gauge";
import type { ProgressInput } from "../../../src/core/progress-gauge";

function issue(over: Partial<ProgressInput> = {}): ProgressInput {
  return {
    kind: "issue",
    closed: false,
    start: "2026-12-01",
    due: "2026-12-10",
    closedAt: null,
    updatedAt: "2026-12-03T00:00:00Z",
    assigneeNames: [],
    milestones: [],
    ...over,
  };
}

describe("computeProgressMetrics", () => {
  it("理想・計画・実績を同じ残り件数の尺度で返す", () => {
    const result = computeProgressMetrics(
      [
        issue({ due: "2026-12-05", closed: true, closedAt: "2026-12-03" }),
        issue({ due: "2026-12-10" }),
        issue({ due: "2026-12-20" }),
      ],
      "2026-12-10",
    );
    expect(result).toMatchObject({ total: 3, planned: 1, actual: 2 });
    expect(result.ideal).toBeCloseTo(30 / 19);
    expect(result.chart.kind).toBe("chart");
  });

  it("今日が期間の前後でも理想値を期間の端に固定する", () => {
    const tasks = [issue({ start: "2026-12-10", due: "2026-12-12" })];
    expect(computeProgressMetrics(tasks, "2026-12-01").ideal).toBe(1);
    expect(computeProgressMetrics(tasks, "2026-12-20").ideal).toBe(0);
  });

  it("期間が決まらないときも計画・実績を返し、理想は算出不可にする", () => {
    const result = computeProgressMetrics([issue({ start: null, due: null })], "2026-12-05");
    expect(result).toMatchObject({ total: 1, ideal: null, planned: 1, actual: 1 });
    expect(result.chart).toEqual({ kind: "none", reason: "noDue" });
  });
});

describe("computeProgressGroups", () => {
  it("全体、マイルストーン別、担当者別を名前順に返す", () => {
    const groups = computeProgressGroups(
      [
        issue({ assigneeNames: ["山田", "佐藤"], milestones: ["v2", "v1"] }),
        issue({ assigneeNames: ["佐藤"], milestones: ["v1"] }),
        issue({ assigneeNames: [], milestones: [] }),
      ],
      "2026-12-05",
    );
    expect(groups.map((group) => [group.kind, group.name, group.metrics.total])).toEqual([
      ["overall", "全体", 3],
      ["milestone", "v1", 2],
      ["milestone", "v2", 1],
      ["assignee", "佐藤", 2],
      ["assignee", "山田", 1],
    ]);
  });
});

describe("computeProgressGroups: 親子関係(parent-child/hide-children)", () => {
  it("全体と分類別の総件数は、親課題と子課題をどちらも数え、親子関係で変わらない", () => {
    const flat = [issue({ milestones: ["v1"] }), issue({ milestones: ["v1"] })];
    const family = [
      { ...issue({ milestones: ["v1"] }), parentId: null },
      { ...issue({ milestones: ["v1"] }), parentId: "親" },
    ];
    const metrics = (tasks: ProgressInput[]) =>
      computeProgressGroups(tasks, "2026-12-10").map(({ kind, name, metrics }) => ({
        kind,
        name,
        metrics,
      }));
    expect(metrics(family)).toEqual(metrics(flat));
    expect(computeProgressGroups(family, "2026-12-10")[0]?.metrics.total).toBe(2);
  });
});
