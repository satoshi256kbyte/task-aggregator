import { describe, expect, it } from "vitest";
import {
  backlogUrlTemplate,
  isHandoffKey,
  parseCsvHandoff,
  serializeCsvHandoff,
} from "../../../src/core/csv-import-handoff";

describe("案件の追加への一時データ", () => {
  it("書いたものを読める", () => {
    const raw = serializeCsvHandoff({ version: 1, kind: "csv-import", key: "ABC_1" });
    expect(parseCsvHandoff(raw)).toEqual({
      kind: "ok",
      handoff: { version: 1, kind: "csv-import", key: "ABC_1" },
    });
  });
  it("ないときは none、形が違うときは invalid", () => {
    expect(parseCsvHandoff(null)).toEqual({ kind: "none" });
    for (const raw of [
      "{",
      "[]",
      "1",
      "null",
      JSON.stringify({ version: 2, kind: "csv-import", key: "A" }),
      JSON.stringify({ version: 1, kind: "other", key: "A" }),
      JSON.stringify({ version: 1, kind: "csv-import", key: "a" }),
      JSON.stringify({ version: 1, kind: "csv-import", key: "A".repeat(33) }),
      JSON.stringify({ version: 1, kind: "csv-import", key: "A/B" }),
      JSON.stringify({ version: 1, kind: "csv-import" }),
    ]) {
      expect(parseCsvHandoff(raw)).toEqual({ kind: "invalid" });
    }
  });
  it("キーは32文字まで", () => {
    expect(isHandoffKey("A".repeat(32))).toBe(true);
    expect(isHandoffKey("")).toBe(false);
    expect(isHandoffKey(1)).toBe(false);
  });
  it("URL のひな形", () => {
    expect(backlogUrlTemplate("ABC")).toBe("https://<スペース>/projects/ABC");
  });
});
