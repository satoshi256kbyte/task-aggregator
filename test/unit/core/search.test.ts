import { describe, expect, it } from "vitest";
import {
  addKeyword,
  isMatchMode,
  matchesKeywords,
  removeKeywordAt,
  suggestions,
} from "../../../src/core/search";
import type { Searchable } from "../../../src/core/search";

const t = (assigneeNames: string[], milestones: string[], tags: string[]): Searchable => ({
  assigneeNames,
  milestones,
  tags,
});

describe("suggestions(docs/画面構成.md「検索ボックス」)", () => {
  const tasks = [
    t(["山田 太郎", "Sato"], ["v1"], ["bug", "UI"]),
    t(["山田 太郎"], ["v2"], ["bug"]),
    t(["sato"], ["v1"], ["ui"]),
  ];

  it("入れた文字を含む値を、担当者、マイルストーン、タグの順に、種類つきで出す。大文字と小文字は区別しない", () => {
    expect(suggestions(tasks, "u")).toEqual([
      { kind: "tag", value: "bug" },
      { kind: "tag", value: "UI" },
      { kind: "tag", value: "ui" },
    ]);
    expect(suggestions(tasks, "SATO")).toEqual([
      { kind: "assignee", value: "Sato" },
      { kind: "assignee", value: "sato" },
    ]);
  });

  it("種類ごとに件数の多い順、同じなら辞書順にする", () => {
    expect(suggestions(tasks, "v")).toEqual([
      { kind: "milestone", value: "v1" },
      { kind: "milestone", value: "v2" },
    ]);
  });

  it("種類ごとに10件までにし、空の文字では出さない", () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      t([], [], [`tag${String(i).padStart(2, "0")}`]),
    );
    expect(suggestions(many, "tag")).toHaveLength(10);
    expect(suggestions(tasks, "  ")).toEqual([]);
  });

  it("1つのタスクの同じ値は、1件と数える", () => {
    expect(suggestions([t([], [], ["a", "a"]), t([], [], ["b"]), t([], [], ["b"])], "")).toEqual(
      [],
    );
    expect(suggestions([t([], [], ["a", "a"]), t([], [], ["b"]), t([], [], ["b"])], "a")).toEqual([
      { kind: "tag", value: "a" },
    ]);
  });
});

describe("matchesKeywords", () => {
  const task = t(["山田 太郎", "Sato"], ["v1", "v2"], ["bug"]);

  it("キーワードがなければ当てはまる", () => {
    expect(matchesKeywords(task, [])).toBe(true);
  });

  it("担当者は、だれか1人が同じなら当てはまる。大文字と小文字は区別しない", () => {
    expect(matchesKeywords(task, [{ kind: "assignee", value: "sato" }])).toBe(true);
    expect(matchesKeywords(task, [{ kind: "assignee", value: "鈴木" }])).toBe(false);
  });

  it("同じ種類はどれか、違う種類はすべてに当てはまるもの", () => {
    expect(
      matchesKeywords(task, [
        { kind: "milestone", value: "v9" },
        { kind: "milestone", value: "v2" },
      ]),
    ).toBe(true);
    expect(
      matchesKeywords(task, [
        { kind: "milestone", value: "v2" },
        { kind: "tag", value: "ui" },
      ]),
    ).toBe(false);
  });

  it("addKeyword は、同じ種類と値を1つにする", () => {
    const one = addKeyword([], { kind: "tag", value: "Bug" });
    expect(addKeyword(one, { kind: "tag", value: "bug" })).toEqual(one);
    expect(addKeyword(one, { kind: "milestone", value: "bug" })).toHaveLength(2);
  });
});

describe("matchesKeywords の組み合わせ方(docs/機能-課題の絞り込み.md「条件の組み合わせ方を選ぶ」)", () => {
  const task = t(["山田"], ["v1"], ["bug", "ui"]);
  const assignee = { kind: "assignee" as const, value: "山田" };
  const tagBug = { kind: "tag" as const, value: "BUG" };
  const tagPerf = { kind: "tag" as const, value: "perf" };
  const v2 = { kind: "milestone" as const, value: "v2" };

  it("省略と by-kind は、違う種類はすべてに、同じ種類はどれかに当てはまる", () => {
    expect(matchesKeywords(task, [assignee, tagBug, tagPerf])).toBe(true);
    expect(matchesKeywords(task, [assignee, v2], "by-kind")).toBe(false);
  });

  it("all は、同じ種類でも、すべてのキーワードに当てはまるものだけ", () => {
    expect(matchesKeywords(task, [tagBug, tagPerf], "all")).toBe(false);
    expect(matchesKeywords(task, [tagBug, { kind: "tag", value: "UI" }, assignee], "all")).toBe(
      true,
    );
  });

  it("any は、種類にかかわらず、どれか1つに当てはまる", () => {
    expect(matchesKeywords(task, [v2, tagPerf], "any")).toBe(false);
    expect(matchesKeywords(task, [v2, assignee], "any")).toBe(true);
  });

  it("キーワードがなければ、どの組み合わせ方でも当てはまる", () => {
    for (const mode of ["by-kind", "all", "any"] as const) {
      expect(matchesKeywords(task, [], mode)).toBe(true);
    }
  });
});

describe("札を外す・組み合わせ方の型", () => {
  it("removeKeywordAt は、指した1つだけを除く", () => {
    const a = { kind: "tag" as const, value: "a" };
    const b = { kind: "tag" as const, value: "b" };
    expect(removeKeywordAt([a, b], 0)).toEqual([b]);
    expect(removeKeywordAt([a, b], 5)).toEqual([a, b]);
  });

  it("isMatchMode は3つの名前だけ通す", () => {
    expect(["by-kind", "all", "any"].every(isMatchMode)).toBe(true);
    expect([undefined, "ALL", "", 1].some(isMatchMode)).toBe(false);
  });
});
