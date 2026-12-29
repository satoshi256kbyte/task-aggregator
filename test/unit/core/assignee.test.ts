import { describe, expect, it } from "vitest";
import { buildAssigneeIndex, choiceFor } from "../../../src/core/assignee";
import type { AssigneeEntry } from "../../../src/core/assignee";

const entries: AssigneeEntry[] = [
  { assignee: "Taro", service: "github" },
  { assignee: "taro!", service: "backlog" },
  { assignee: "solo", service: "github" },
  { assignee: "!!!", service: "github" },
  { assignee: "m1", service: "github" },
];
const members = [{ name: "山田 太郎", accounts: ["m1", "m2", "", "m1"] }];

describe("choiceFor(課題の画面で選べる担当者)", () => {
  const index = buildAssigneeIndex(entries, members);

  it("担当なしには作らない", () => {
    expect(choiceFor(index, null)).toBeNull();
  });

  it("対応表の人は、対応表の全表記を、重複と空を除いて持つ", () => {
    expect(choiceFor(index, "m1")).toEqual({ displayName: "山田 太郎", spellings: ["m1", "m2"] });
  });

  it("自動の組は、組の全表記を持つ。どちらの表記からでも同じになる", () => {
    const a = choiceFor(index, "Taro");
    expect(a).toEqual({ displayName: "Taro", spellings: ["Taro", "taro!"] });
    expect(choiceFor(index, "taro!")).toEqual(a);
  });

  it("決まらない表記は、その表記だけを持つ", () => {
    expect(choiceFor(index, "solo")).toEqual({ displayName: "solo", spellings: ["solo"] });
    expect(choiceFor(index, "!!!")).toEqual({ displayName: "!!!", spellings: ["!!!"] });
  });

  it("空の表記には作らない", () => {
    expect(choiceFor(index, "")).toBeNull();
  });
});
