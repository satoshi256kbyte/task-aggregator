import { describe, expect, it } from "vitest";
import { describedBy, issueId, issueText, lookupIssues } from "../../../../src/web/settings/issues";

describe("保存を断られた理由", () => {
  it("場所から、id に使える文字と、固定の文を引く", () => {
    const lookup = lookupIssues([
      { path: "projects[1].sources[0]", code: "url-shape" },
      { path: "credentials[0].tokenEnv", code: "env-format" },
    ]);
    expect(lookup("projects[1].sources[0]")).toEqual({
      id: "issue-projects-1-sources-0",
      text: "URL の形が正しくありません",
    });
    expect(lookup("credentials[0].tokenEnv")?.id).toBe("issue-credentials-0-tokenEnv");
    expect(lookup("projects[0].name")).toBeUndefined();
  });

  it("同じ場所に2つあれば、最初のものを出す", () => {
    const lookup = lookupIssues([
      { path: "projects[0].key", code: "key-format" },
      { path: "projects[0].key", code: "key-duplicate" },
    ]);
    expect(lookup("projects[0].key")?.text).toBe(issueText("key-format"));
  });

  it("知らない種類も、固定の文になる。サーバーの文字列をそのまま出さない", () => {
    expect(issueText("<b>x</b>")).toBe("保存できない値があります");
    expect(issueText("too-many")).toBe("行や文字が多すぎます");
  });

  it("全体の間違いの場所(空)にも id を作る", () => {
    expect(issueId("")).toBe("issue-settings");
  });

  it("理由があるときだけ、入力欄を理由と結び付ける", () => {
    expect(describedBy(undefined)).toEqual({});
    expect(describedBy({ id: "issue-x", text: "t" })).toEqual({
      "aria-invalid": true,
      "aria-describedby": "issue-x",
    });
  });
});
