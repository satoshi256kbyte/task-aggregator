import { describe, expect, it } from "vitest";
import { addKeyword, matchesKeywords, suggestions } from "../../../src/core/search";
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
