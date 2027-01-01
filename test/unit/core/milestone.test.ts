import { describe, expect, it } from "vitest";
import { buildMilestoneIndex, resolveMilestones } from "../../../src/core/milestone";
import { suggestions, matchesKeywords } from "../../../src/core/search";

const groups = [
  { name: "v1.2", milestones: ["v1.2 リリース", "v1.2", "release-1.2"] },
  { name: "v2", milestones: ["v2.0", "release-2"] },
];
const index = buildMilestoneIndex(groups);

describe("resolveMilestones(docs/機能-マイルストーンの名寄せ.md)", () => {
  it("組に入った名前は組の題にし、入っていない名前は元の名前のままにする", () => {
    expect(resolveMilestones(index, ["v1.2 リリース", "別のリリース"]).names).toEqual([
      "v1.2",
      "別のリリース",
    ]);
  });

  it("同じ組の名前が2つあっても、題は1つ。元の並びの順を保つ", () => {
    expect(resolveMilestones(index, ["release-2", "v1.2", "v2.0", "v1.2 リリース"]).names).toEqual([
      "v2",
      "v1.2",
    ]);
  });

  it("完全に同じ文字列だけを照らす(大文字小文字、空白の違いはまとめない)", () => {
    expect(resolveMilestones(index, ["V1.2", "v1.2 "]).names).toEqual(["V1.2", "v1.2 "]);
  });

  it("選べるマイルストーンは、組なら組の全部の名前、組でなければその名前だけを持つ", () => {
    expect(resolveMilestones(index, ["v1.2", "solo"]).choices).toEqual([
      { displayName: "v1.2", spellings: ["v1.2 リリース", "v1.2", "release-1.2"] },
      { displayName: "solo", spellings: ["solo"] },
    ]);
  });

  it("空の名前は、選べるマイルストーンにしない", () => {
    expect(resolveMilestones(index, [""]).choices).toEqual([]);
  });

  it("組がなければ、元の名前のまま", () => {
    expect(resolveMilestones(buildMilestoneIndex([]), ["a", "b"])).toEqual({
      names: ["a", "b"],
      choices: [
        { displayName: "a", spellings: ["a"] },
        { displayName: "b", spellings: ["b"] },
      ],
    });
  });
});

describe("1つの名前が複数の組に入るとき", () => {
  it("上の組を使う", () => {
    const overlapped = buildMilestoneIndex([
      { name: "上", milestones: ["x", "y"] },
      { name: "下", milestones: ["y", "z"] },
    ]);
    expect(resolveMilestones(overlapped, ["y", "z"]).names).toEqual(["上", "下"]);
  });
});

describe("検索ボックスと絞り込み(match-milestones/filter-by-group)", () => {
  const tasks = [
    { assigneeNames: [], tags: [], milestones: resolveMilestones(index, ["v1.2 リリース"]).names },
    { assigneeNames: [], tags: [], milestones: resolveMilestones(index, ["release-1.2"]).names },
    { assigneeNames: [], tags: [], milestones: resolveMilestones(index, ["v9"]).names },
  ];

  it("候補には組の題が1つ出て、元の名前は出ない。組に入っていないものは元の名前で出る", () => {
    expect(suggestions(tasks, "v")).toEqual([
      { kind: "milestone", value: "v1.2" },
      { kind: "milestone", value: "v9" },
    ]);
    expect(suggestions(tasks, "release")).toEqual([]);
  });

  it("組の題を選ぶと、組に入ったどのマイルストーンの課題も当てはまる", () => {
    const keywords = [{ kind: "milestone" as const, value: "v1.2" }];
    expect(tasks.map((t) => matchesKeywords(t, keywords))).toEqual([true, true, false]);
  });
});
