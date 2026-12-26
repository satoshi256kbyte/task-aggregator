import { describe, expect, it } from "vitest";
import { linkList, markdownLink } from "../../../src/core/task-links";

describe("markdownLink(docs/機能-課題のリンクのコピー.md、設計 PR #89)", () => {
  it("[題名](URL) の1行にする", () => {
    expect(markdownLink("ログインできない", "https://github.com/o/r/issues/1")).toBe(
      "[ログインできない](https://github.com/o/r/issues/1)",
    );
  });

  it("題名の \\、[、] は前に \\ を付け、改行は空白にする", () => {
    expect(markdownLink("a\\b [x] c\r\nd\ne", "https://x.example/1")).toBe(
      "[a\\\\b \\[x\\] c d e](https://x.example/1)",
    );
  });

  it("URL に括弧があるときは < > で囲み、リンクの形を崩さない", () => {
    expect(markdownLink("t", "https://x.example/a(b)")).toBe("[t](<https://x.example/a(b)>)");
  });
});

describe("linkList(選んだ課題をまとめる)", () => {
  const task = (title: string, openUrl?: string) => ({
    title,
    ...(openUrl === undefined ? {} : { openUrl }),
  });

  it("渡した順に、1件1行の - [題名](URL) にする", () => {
    expect(
      linkList([task("一", "https://x.example/1"), task("二", "https://x.example/2")]),
    ).toEqual({
      text: "- [一](https://x.example/1)\n- [二](https://x.example/2)",
      copied: 2,
      skipped: 0,
    });
  });

  it("openUrl のない課題は飛ばして数える", () => {
    expect(linkList([task("一"), task("二", "https://x.example/2")])).toEqual({
      text: "- [二](https://x.example/2)",
      copied: 1,
      skipped: 1,
    });
  });

  it("どれもリンクがなければ、空の文字", () => {
    expect(linkList([task("一")])).toEqual({ text: "", copied: 0, skipped: 1 });
  });
});
