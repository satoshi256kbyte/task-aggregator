import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, fingerprint, paginate } from "../../../src/mcp/cursor";

const items = Array.from({ length: 5 }, (_, i) => i);

describe("cursor の作り方と読み方(research R3)", () => {
  it("作った cursor を読むと、同じ位置、指紋、generation に戻る", () => {
    const text = encodeCursor({ offset: 3, fingerprint: "abc", generation: 7 });
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(text)).toEqual({ offset: 3, fingerprint: "abc", generation: 7 });
  });

  it("壊れた cursor は読めない", () => {
    for (const bad of [
      "",
      "%%%",
      Buffer.from("not json").toString("base64url"),
      Buffer.from(JSON.stringify({ v: 1, o: -1, f: "a", g: 0 })).toString("base64url"),
      Buffer.from(JSON.stringify({ v: 1, o: 1.5, f: "a", g: 0 })).toString("base64url"),
      Buffer.from(JSON.stringify({ v: 2, o: 1, f: "a", g: 0 })).toString("base64url"),
      Buffer.from(JSON.stringify({ v: 1, o: 1, f: 3, g: 0 })).toString("base64url"),
      Buffer.from(JSON.stringify({ v: 1, o: 1, f: "a" })).toString("base64url"),
      Buffer.from(JSON.stringify([1, 2])).toString("base64url"),
      "a".repeat(5000),
    ]) {
      expect(decodeCursor(bad), bad.slice(0, 20)).toBeNull();
    }
  });

  it("指紋は、配列の値の順と大文字と小文字によらず同じで、入力が違えば違う", () => {
    const a = fingerprint({ project: "案件", tags: ["UI", "bug"], limit: 10 });
    expect(fingerprint({ limit: 10, tags: ["bug", "ui"], project: "案件" })).toBe(a);
    expect(fingerprint({ project: "案件", tags: ["bug"], limit: 10 })).not.toBe(a);
    expect(fingerprint({ project: "案件", tags: ["UI", "bug"], limit: 20 })).not.toBe(a);
    expect(fingerprint({ project: "別", tags: ["UI", "bug"], limit: 10 })).not.toBe(a);
  });
});

describe("ページ送り", () => {
  it("limit ずつ返し、最後のページでは続きの cursor がない", () => {
    const first = paginate(items, { limit: 2 }, "f", 1);
    expect(first.ok && first.items).toEqual([0, 1]);
    expect(first.ok && typeof first.nextCursor).toBe("string");
    if (!first.ok || first.nextCursor === null) throw new Error("続きがない");
    const second = paginate(items, { limit: 2, cursor: first.nextCursor }, "f", 1);
    expect(second.ok && second.items).toEqual([2, 3]);
    if (!second.ok || second.nextCursor === null) throw new Error("続きがない");
    const last = paginate(items, { limit: 2, cursor: second.nextCursor }, "f", 1);
    expect(last).toEqual({ ok: true, items: [4], nextCursor: null });
  });

  it("ちょうど割り切れるときも、空のページを返さない", () => {
    const page = paginate([1, 2], { limit: 2 }, "f", 1);
    expect(page).toEqual({ ok: true, items: [1, 2], nextCursor: null });
  });

  it("入力の違う cursor、generation の変わった cursor、件数を超えた位置の cursor は断る", () => {
    const first = paginate(items, { limit: 2 }, "f", 1);
    if (!first.ok || first.nextCursor === null) throw new Error("続きがない");
    expect(paginate(items, { limit: 2, cursor: first.nextCursor }, "other", 1)).toEqual({
      ok: false,
    });
    expect(paginate(items, { limit: 2, cursor: first.nextCursor }, "f", 2)).toEqual({ ok: false });
    const beyond = encodeCursor({ offset: 99, fingerprint: "f", generation: 1 });
    expect(paginate(items, { limit: 2, cursor: beyond }, "f", 1)).toEqual({ ok: false });
    expect(paginate(items, { limit: 2, cursor: "壊れた" }, "f", 1)).toEqual({ ok: false });
  });
});
