import { describe, expect, it } from "vitest";
import { checkSettings, usableSettings } from "../../../src/config/settings-api";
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
        { url: "https://backlog.example.co.jp/projects/PROJ_B", csv: "/csv/proj_b.csv" },
      ],
    },
  ],
  credentials: [
    { urlPrefix: "https://other.backlog.jp/", tokenEnv: "BACKLOG_API_KEY_OTHER" },
    { urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GITLAB_TOKEN_X" },
  ],
  members: [{ name: "山田太郎", accounts: ["taro", "tyamada"] }],
  milestoneGroups: [{ name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] }],
};

const errors = (input: unknown) => {
  const result = checkSettings(input);
  return result.ok ? [] : result.errors;
};

describe("checkSettings", () => {
  it("通る設定は、同じ中身で返す(独自のドメインの Backlog も csv があれば通る)", () => {
    expect(checkSettings(valid)).toEqual({ ok: true, value: valid });
  });

  it("空の設定は通る", () => {
    expect(
      checkSettings({ projects: [], credentials: [], members: [], milestoneGroups: [] }),
    ).toEqual({
      ok: true,
      value: { projects: [], credentials: [], members: [], milestoneGroups: [] },
    });
  });

  it("知らない項目は、保存する形に入れない", () => {
    const result = checkSettings({
      ...valid,
      extra: 1,
      projects: [{ ...valid.projects[0], color: "red" }],
    });
    expect(result).toEqual({ ok: true, value: valid });
  });

  it("オブジェクトでないもの、3つの設定が配列でないものは shape", () => {
    expect(errors(null)).toEqual([{ path: "", code: "shape" }]);
    expect(errors({ projects: [], credentials: "x" })).toEqual([
      { path: "credentials", code: "shape" },
      { path: "members", code: "shape" },
    ]);
  });

  it("場所は projects[1].sources[0] の形で、種類は既存の検査の名前", () => {
    const input = {
      projects: [
        { name: "A", key: "K1", sources: ["https://github.com/o/r"] },
        { name: "A", key: "K1", sources: ["ftp://x/y"] },
        { name: "B", key: "lower", sources: [] },
      ],
      credentials: [
        { urlPrefix: "https://github.com/a/", tokenEnv: "GITHUB_TOKEN_A" },
        { urlPrefix: "https://github.com/a/", tokenEnv: "bad" },
      ],
      members: [
        { name: "山田", accounts: ["a"] },
        { name: "山田", accounts: [" "] },
      ],
    };
    expect(errors(input)).toEqual(
      expect.arrayContaining([
        { path: "projects[1].name", code: "name-duplicate" },
        { path: "projects[1].key", code: "key-duplicate" },
        { path: "projects[1].sources[0]", code: "url-shape" },
        { path: "projects[2].key", code: "key-format" },
        { path: "projects[2].sources", code: "sources-empty" },
        { path: "credentials[1].urlPrefix", code: "prefix-duplicate" },
        { path: "credentials[1].tokenEnv", code: "env-format" },
        { path: "members[1].name", code: "name-duplicate" },
        { path: "members[1].accounts[0]", code: "account-blank" },
      ]),
    );
  });

  it("サービスの決まらないホストは service-required、Backlog 以外の csv は csv-place", () => {
    const input = {
      ...valid,
      projects: [
        {
          name: "A",
          sources: [
            "https://git.example.com/a/b",
            { url: "https://github.com/o/r", csv: "/csv/a.csv" },
          ],
        },
      ],
    };
    expect(errors(input)).toEqual([
      { path: "projects[0].sources[0]", code: "service-required" },
      { path: "projects[0].sources[1].csv", code: "csv-place" },
    ]);
  });

  it("文字列でない項目は shape", () => {
    expect(errors({ ...valid, members: [{ name: 1, accounts: ["a"] }] })).toEqual(
      expect.arrayContaining([{ path: "members[0].name", code: "shape" }]),
    );
  });

  it("行が上限を超えたら shape(既存の IssueKind の名前)", () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({
      name: `m${String(i)}`,
      accounts: ["a"],
    }));
    expect(errors({ ...valid, members: many })).toEqual([{ path: "", code: "shape" }]);
  });

  it("結果に、入力した文字列を入れない", () => {
    const secret = "SECRET-VALUE-123";
    const result = checkSettings({
      projects: [{ name: secret, key: secret, sources: [secret] }],
      credentials: [{ urlPrefix: secret, tokenEnv: secret }],
      members: [{ name: secret, accounts: [""] }],
    });
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});

describe("usableSettings", () => {
  it("通らない行を外し、場所だけを返す。重なったときは上を残す", () => {
    const document: SettingsDocument = {
      ...valid,
      members: [
        { name: "山田", accounts: ["a"] },
        { name: "山田", accounts: ["b"] },
      ],
    };
    expect(usableSettings(document)).toEqual({
      value: { ...valid, members: [{ name: "山田", accounts: ["a"] }] },
      issues: ["members[1].name"],
    });
  });

  it("マイルストーンの組: 名前の重なりは、その名前だけをあとの組から外す。2つ未満になった組と、ほかの間違いのある組は使わない", () => {
    const document: SettingsDocument = {
      ...valid,
      milestoneGroups: [
        { name: "上", milestones: ["a", "b"] },
        { name: "下", milestones: ["b", "c", "d"] },
        { name: "消える", milestones: ["a", "e"] },
        { name: "", milestones: ["f", "g"] },
        { name: "短い", milestones: ["h"] },
      ],
    };
    expect(usableSettings(document)).toEqual({
      value: {
        ...valid,
        milestoneGroups: [
          { name: "上", milestones: ["a", "b"] },
          { name: "下", milestones: ["c", "d"] },
        ],
      },
      issues: [
        "milestoneGroups[1].milestones[0]",
        "milestoneGroups[2].milestones[0]",
        "milestoneGroups[3].name",
        "milestoneGroups[4].milestones",
      ],
    });
  });
});

describe("マイルストーンの組の保存の検査(match-milestones/keep-one-group-per-name)", () => {
  const group = (name: string, milestones: unknown) => ({ name, milestones });

  it("正しい組は通る。milestoneGroups がなければ空として受ける", () => {
    expect(checkSettings({ ...valid, milestoneGroups: [group("v", ["a", "b"])] }).ok).toBe(true);
    const without = {
      projects: valid.projects,
      credentials: valid.credentials,
      members: valid.members,
    };
    expect(checkSettings(without)).toEqual({ ok: true, value: { ...valid, milestoneGroups: [] } });
  });

  it("すでに別の組に入っている名前は断り、重なった場所を示す(同じ組の中も)", () => {
    expect(
      errors({
        ...valid,
        milestoneGroups: [
          group("上", ["a", "b"]),
          group("下", ["b", "c"]),
          group("同", ["d", "d"]),
        ],
      }),
    ).toEqual([
      { path: "milestoneGroups[1].milestones[0]", code: "milestone-duplicate" },
      { path: "milestoneGroups[2].milestones[1]", code: "milestone-duplicate" },
    ]);
  });

  it("題の長さと重なり、名前が2つ未満を断る。名前が文字列でないときと配列でないときは shape", () => {
    expect(
      errors({
        ...valid,
        milestoneGroups: [
          group("", ["a", "b"]),
          group("x".repeat(101), ["c", "d"]),
          group("同", ["e", "f"]),
          group("同", ["g", "h"]),
          group("短", ["i"]),
        ],
      }),
    ).toEqual([
      { path: "milestoneGroups[0].name", code: "name-length" },
      { path: "milestoneGroups[1].name", code: "name-length" },
      { path: "milestoneGroups[3].name", code: "name-duplicate" },
      { path: "milestoneGroups[4].milestones", code: "milestones-short" },
    ]);
    expect(
      errors({
        ...valid,
        milestoneGroups: [group("型", ["j", 1]), group("配列でない", "k")],
      }),
    ).toEqual(
      expect.arrayContaining([
        { path: "milestoneGroups[0].milestones[1]", code: "shape" },
        { path: "milestoneGroups[1].milestones", code: "shape" },
      ]),
    );
  });

  it("milestoneGroups が配列でなければ shape。結果に入力した文字列を入れない", () => {
    expect(errors({ ...valid, milestoneGroups: "x" })).toEqual([
      { path: "milestoneGroups", code: "shape" },
    ]);
    const secret = "SECRET-MILESTONE";
    expect(
      JSON.stringify(
        checkSettings({ ...valid, milestoneGroups: [group(secret, [secret, secret])] }),
      ),
    ).not.toContain(secret);
  });
});
