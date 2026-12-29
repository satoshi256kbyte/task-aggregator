import { describe, expect, it } from "vitest";
import { cleanAssignees } from "../../../src/core/normalize";
import { buildState } from "../../../src/core/view-state";
import type { SourceInfo } from "../../../src/core/view-state";
import type { CacheFile, Task } from "../../../src/core/types";

describe("cleanAssignees(docs/データ構造.md の担当者の決まり)", () => {
  it("空の表記と null を捨て、重なりを1つにして、元の並びを保つ", () => {
    expect(cleanAssignees(["b", null, "", "a", "b"])).toEqual(["b", "a"]);
  });

  it("20人を超える分を捨てる", () => {
    const many = Array.from({ length: 25 }, (_, i) => `u${String(i)}`);
    expect(cleanAssignees(many)).toEqual(many.slice(0, 20));
  });

  it("1人100文字を超える分を、文字の区切りで捨てる", () => {
    const long = "😀".repeat(101);
    expect(cleanAssignees([long])).toEqual(["😀".repeat(100)]);
  });
});

function task(id: string, assignees: string[]): Task {
  return {
    id,
    kind: "issue",
    service: "github",
    title: id,
    status: "open",
    closed: false,
    parentId: null,
    assignees,
    tags: [],
    milestones: [],
    start: null,
    due: null,
    url: "https://github.com/o/r/issues/1",
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
  };
}

describe("buildState の複数の担当者(設計 PR #87)", () => {
  const sources: SourceInfo[] = [{ key: "github:github.com/o/r", service: "github", label: "o/r" }];
  const cacheOf = (tasks: Task[]): CacheFile => ({
    version: 5,
    sources: {
      "github:github.com/o/r": {
        fetchedAt: "2026-12-01T00:00:00Z",
        complete: true,
        tasks,
        commentsSince: null,
        refetch: null,
      },
    },
  });

  it("担当者ごとに名寄せし、元の並びで全員を出す", () => {
    const state = buildState(
      "案件",
      { kind: "project" },
      sources,
      cacheOf([task("t1", ["zed", "taro"])]),
      false,
      new Map(),
      [{ name: "山田 太郎", accounts: ["taro"] }],
    );
    expect(state.tasks[0]?.assigneeNames).toEqual(["zed", "山田 太郎"]);
  });

  it("名寄せで同じ人になった表記は、1つの名前にする", () => {
    const state = buildState(
      "案件",
      { kind: "project" },
      sources,
      cacheOf([task("t1", ["taro", "t-yamada"])]),
      false,
      new Map(),
      [{ name: "山田 太郎", accounts: ["taro", "t-yamada"] }],
    );
    expect(state.tasks[0]?.assigneeNames).toEqual(["山田 太郎"]);
  });

  it("担当者がいなければ空の配列", () => {
    const state = buildState(
      "案件",
      { kind: "project" },
      sources,
      cacheOf([task("t1", [])]),
      false,
    );
    expect(state.tasks[0]?.assigneeNames).toEqual([]);
    expect(state.tasks[0]?.assigneeTip).toBeNull();
  });
});
