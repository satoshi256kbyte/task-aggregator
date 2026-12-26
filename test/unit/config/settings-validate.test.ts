import { describe, expect, it } from "vitest";
import { validateSettings } from "../../../src/config/settings-validate";
import type { SettingsDocument } from "../../../src/core/messages";

const valid: SettingsDocument = {
  projects: [
    {
      name: "案件A",
      key: "ACME",
      sources: [
        "https://example.backlog.com/projects/PROJ_A",
        "https://github.com/org/front",
        { url: "https://github.com/orgs/org/projects/3", dueField: "期限" },
        "https://gitlab.com/group/sub/project",
        { url: "https://example.backlog.com/projects/PROJ_B", csv: "/csv/proj_b.csv" },
      ],
    },
  ],
  credentials: [
    { urlPrefix: "https://other.backlog.jp/", tokenEnv: "BACKLOG_API_KEY_OTHER" },
    { urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GITLAB_TOKEN_X" },
  ],
  members: [{ name: "山田太郎", accounts: ["taro", "tyamada"] }],
};

const codes = (input: unknown): { path: string; code: string }[] => {
  const result = validateSettings(input);
  return result.ok ? [] : result.errors;
};

describe("validateSettings", () => {
  it("通る設定は、何も変えずに返す", () => {
    const result = validateSettings(valid);
    expect(result).toEqual({ ok: true, value: valid });
  });

  it("空の設定は通る", () => {
    expect(validateSettings({ projects: [], credentials: [], members: [] })).toMatchObject({
      ok: true,
    });
  });

  it("オブジェクトでないものは、場所 / で断る", () => {
    expect(codes(null)).toEqual([{ path: "", code: "invalid-type" }]);
    expect(codes([])).toEqual([{ path: "", code: "invalid-type" }]);
  });

  it("3つの項目が欠けるか、配列でないときは、その場所で断る", () => {
    expect(codes({ projects: [], credentials: "x" })).toEqual([
      { path: "/credentials", code: "invalid-type" },
      { path: "/members", code: "required" },
    ]);
  });

  it("知らない項目は断る", () => {
    expect(codes({ ...valid, extra: 1 })).toEqual([{ path: "/extra", code: "unknown-field" }]);
  });

  it("案件の名前とキーの重なり、形の違うキーを全部返す", () => {
    const input = {
      ...valid,
      projects: [
        { name: "A", key: "K1", sources: ["https://github.com/o/r"] },
        { name: "A", key: "K1", sources: ["https://github.com/o/r"] },
        { name: "B", key: "lower", sources: ["https://github.com/o/r"] },
        { name: "", sources: ["https://github.com/o/r"] },
      ],
    };
    expect(codes(input)).toEqual([
      { path: "/projects/1/name", code: "duplicate" },
      { path: "/projects/1/key", code: "duplicate" },
      { path: "/projects/2/key", code: "invalid-key" },
      { path: "/projects/3/name", code: "invalid-name" },
    ]);
  });

  it("取得元が0件の案件と、形の違う URL は、その場所で断る", () => {
    const input = {
      ...valid,
      projects: [
        { name: "A", sources: [] },
        { name: "B", sources: ["ftp://x/y", "https://github.com/only-owner"] },
      ],
    };
    expect(codes(input)).toEqual([
      { path: "/projects/0/sources", code: "required" },
      { path: "/projects/1/sources/0", code: "invalid-url" },
      { path: "/projects/1/sources/1", code: "invalid-url" },
    ]);
  });

  it("csv は、Backlog の取得元の、絶対パスの .csv だけ", () => {
    const base = { name: "A" };
    const input = {
      ...valid,
      projects: [
        {
          ...base,
          sources: [
            { url: "https://github.com/o/r", csv: "/csv/a.csv" },
            { url: "https://x.backlog.com/projects/P", csv: "relative/a.csv" },
            { url: "https://x.backlog.com/projects/P", csv: "/csv/a.txt" },
            { url: "https://x.backlog.com/projects/P", csv: "~/a.csv" },
          ],
        },
      ],
    };
    expect(codes(input)).toEqual([
      { path: "/projects/0/sources/0/csv", code: "invalid-csv" },
      { path: "/projects/0/sources/1/csv", code: "invalid-csv" },
      { path: "/projects/0/sources/2/csv", code: "invalid-csv" },
      { path: "/projects/0/sources/3/csv", code: "invalid-csv" },
    ]);
  });

  it("独自のドメインの Backlog でも、csv があれば通る。csv がなければ、サービスが決まらず断る", () => {
    const custom = "https://backlog.example.co.jp/projects/PROJ";
    const projects = (source: unknown) => [{ name: "A", sources: [source] }];
    expect(
      validateSettings({ ...valid, projects: projects({ url: custom, csv: "/csv/a.csv" }) }).ok,
    ).toBe(true);
    expect(codes({ ...valid, projects: projects(custom) })).toEqual([
      { path: "/projects/0/sources/0", code: "invalid-url" },
    ]);
  });

  it("トークンの割り当ての形と重なりを、項目の場所で返す", () => {
    const input = {
      ...valid,
      credentials: [
        { urlPrefix: "https://github.com/a/", tokenEnv: "GITHUB_TOKEN_A" },
        { urlPrefix: "https://github.com/a/", tokenEnv: "GITHUB_TOKEN_B" },
        { urlPrefix: "https://github.com/b", tokenEnv: "ok" },
        { urlPrefix: "https://github.com/c/", tokenEnv: "GITHUB_TOKEN_C", service: "svn" },
      ],
    };
    expect(codes(input)).toEqual([
      { path: "/credentials/1/urlPrefix", code: "duplicate" },
      { path: "/credentials/2/urlPrefix", code: "invalid-url" },
      { path: "/credentials/2/tokenEnv", code: "invalid-token-env" },
      { path: "/credentials/3/service", code: "invalid-service" },
    ]);
  });

  it("担当者の対応表の名前の重なりと、空の表記を返す", () => {
    const input = {
      ...valid,
      members: [
        { name: "山田", accounts: ["a"] },
        { name: "山田", accounts: ["b"] },
        { name: "佐藤", accounts: [] },
        { name: "鈴木", accounts: ["  "] },
      ],
    };
    expect(codes(input)).toEqual([
      { path: "/members/1/name", code: "duplicate" },
      { path: "/members/2/accounts", code: "required" },
      { path: "/members/3/accounts/0", code: "invalid-account" },
    ]);
  });

  it("文字列の上限を超えたら断る", () => {
    const long = "x".repeat(101);
    expect(codes({ ...valid, members: [{ name: long, accounts: ["a"] }] })).toEqual([
      { path: "/members/0/name", code: "invalid-name" },
    ]);
  });

  it("結果に、入力した文字列を入れない", () => {
    const secret = "SECRET-VALUE-123";
    const result = validateSettings({
      projects: [{ name: secret, key: secret, sources: [secret] }],
      credentials: [{ urlPrefix: secret, tokenEnv: secret }],
      members: [{ name: secret, accounts: [""] }],
    });
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});
