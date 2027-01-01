import { describe, expect, it } from "vitest";
import { normalizeKeywords, validateSavedSearchInput } from "../../../src/core/saved-search";

describe("保存した検索条件の検査", () => {
  it("名前を trim し、キーワードの種類と値を受け付ける", () => {
    expect(
      validateSavedSearchInput({
        name: "  今週の担当分  ",
        keywords: [
          { kind: "assignee", value: "山田 太郎" },
          { kind: "tag", value: "重要" },
        ],
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "今週の担当分",
        match: "by-kind",
        keywords: [
          { kind: "assignee", value: "山田 太郎" },
          { kind: "tag", value: "重要" },
        ],
      },
    });
  });

  it("空のキーワード配列は受け付ける", () => {
    expect(validateSavedSearchInput({ name: "全部", keywords: [] })).toEqual({
      ok: true,
      value: { name: "全部", match: "by-kind", keywords: [] },
    });
  });

  it("組み合わせ方は by-kind、all、any を受け付け、省略は by-kind、ほかは値を返さず断る", () => {
    for (const match of ["by-kind", "all", "any"]) {
      expect(validateSavedSearchInput({ name: "x", match, keywords: [] })).toMatchObject({
        ok: true,
        value: { match },
      });
    }
    const bad = validateSavedSearchInput({ name: "x", match: "秘密", keywords: [] });
    expect(bad).toEqual({ ok: false, errors: [{ path: "match", code: "match" }] });
    expect(JSON.stringify(bad)).not.toContain("秘密");
    expect(validateSavedSearchInput({ name: "x", match: null, keywords: [] }).ok).toBe(false);
  });

  it("名前の長さ、キーワードの形、種類ごとの上限を返す", () => {
    const result = validateSavedSearchInput({
      name: " ",
      keywords: [
        { kind: "unknown", value: "x" },
        { kind: "tag", value: "" },
        ...Array.from({ length: 11 }, (_, index) => ({
          kind: "tag",
          value: `tag-${String(index)}`,
        })),
      ],
    });
    if (result.ok) throw new Error("expected validation failure");
    expect(result.errors.some((error) => error.code === "keyword-limit")).toBe(true);
  });

  it("同じ種類と値の重複を取り除く", () => {
    expect(
      normalizeKeywords([
        { kind: "tag", value: "Bug" },
        { kind: "tag", value: "bug" },
        { kind: "milestone", value: "v1" },
      ]),
    ).toEqual([
      { kind: "tag", value: "Bug" },
      { kind: "milestone", value: "v1" },
    ]);
  });

  it("入力値をエラーへ含めない", () => {
    const result = validateSavedSearchInput({ name: "秘密の名前", keywords: "秘密" });
    expect(JSON.stringify(result)).not.toContain("秘密");
  });
});
