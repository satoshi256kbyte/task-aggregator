import { describe, expect, it } from "vitest";
import {
  choiceKey,
  collectSpellings,
  parseHandoff,
  serializeHandoff,
} from "../../../src/core/name-matching";
import { MAX_ITEMS, MAX_STRING } from "../../../src/core/settings-messages";

describe("collectSpellings(選んだ表示名から表記を集める)", () => {
  it("選んだ順に、重複なしで集める", () => {
    expect(
      collectSpellings([
        { displayName: "山田", spellings: ["yamada", "t-yamada"] },
        { displayName: "山田2", spellings: ["t-yamada", "taro"] },
      ]),
    ).toEqual(["yamada", "t-yamada", "taro"]);
  });

  it("空の表記は入れない", () => {
    expect(collectSpellings([{ displayName: "a", spellings: ["", "x"] }])).toEqual(["x"]);
  });

  it("何も選んでいなければ空", () => {
    expect(collectSpellings([])).toEqual([]);
  });
});

describe("choiceKey", () => {
  it("同じ表示名でも、表記の集合が違えば別の選択肢になる", () => {
    const a = choiceKey({ displayName: "山田", spellings: ["a"] });
    const b = choiceKey({ displayName: "山田", spellings: ["b"] });
    expect(a).not.toBe(b);
  });
});

describe("受け渡しデータの検査", () => {
  const ok = { version: 1, kind: "assignee", spellings: ["a", "<b>\n"] };

  it("書いた形を、そのまま読み戻せる", () => {
    const text = serializeHandoff({ version: 1, kind: "assignee", spellings: ["a", "<b>\n"] });
    expect(parseHandoff(text)).toEqual({ kind: "ok", handoff: ok });
  });

  it("何もなければ none", () => {
    expect(parseHandoff(null)).toEqual({ kind: "none" });
  });

  it.each([
    ["JSON でない", "{"],
    ["配列", "[]"],
    ["未知のバージョン", JSON.stringify({ ...ok, version: 2 })],
    ["未知の種類", JSON.stringify({ ...ok, kind: "milestone" })],
    ["表記が配列でない", JSON.stringify({ ...ok, spellings: "a" })],
    ["表記が空", JSON.stringify({ ...ok, spellings: [] })],
    ["文字列でない表記", JSON.stringify({ ...ok, spellings: ["a", 1] })],
    ["空の表記", JSON.stringify({ ...ok, spellings: ["a", ""] })],
    ["重なる表記", JSON.stringify({ ...ok, spellings: ["a", "a"] })],
    ["長すぎる表記", JSON.stringify({ ...ok, spellings: ["a".repeat(MAX_STRING + 1)] })],
    [
      "多すぎる表記",
      JSON.stringify({
        ...ok,
        spellings: Array.from({ length: MAX_ITEMS + 1 }, (_, i) => `s${String(i)}`),
      }),
    ],
  ])("%s は invalid", (_name, text) => {
    expect(parseHandoff(text)).toEqual({ kind: "invalid" });
  });

  it("上限ちょうどは受け取る", () => {
    const spellings = Array.from({ length: MAX_ITEMS }, (_, i) => `s${String(i)}`);
    spellings[0] = "a".repeat(MAX_STRING);
    expect(parseHandoff(JSON.stringify({ ...ok, spellings })).kind).toBe("ok");
  });
});
