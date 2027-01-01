import { describe, expect, it } from "vitest";
import { envPresence, presenceNames } from "../../../src/config/env-presence";
import type { SettingsDocument } from "../../../src/core/messages";

const settings: SettingsDocument = {
  projects: [
    { name: "A", key: "ACME", sources: ["https://github.com/acme/app"] },
    { name: "B", sources: ["https://gitlab.com/g/p"] },
  ],
  credentials: [{ urlPrefix: "https://other.backlog.jp/", tokenEnv: "BACKLOG_API_KEY_OTHER" }],
  members: [],
  milestoneGroups: [],
};

describe("presenceNames", () => {
  it("デフォルトの3つと、割り当ての名前、キーのある案件の _<キー> 付きを、重ならずに返す", () => {
    expect(presenceNames(settings)).toEqual([
      "BACKLOG_API_KEY",
      "BACKLOG_API_KEY_ACME",
      "GITHUB_TOKEN",
      "GITHUB_TOKEN_ACME",
      "GITLAB_TOKEN",
      "GITLAB_TOKEN_ACME",
      "BACKLOG_API_KEY_OTHER",
      "BACKLOG_API_KEY_OTHER_ACME",
    ]);
  });

  it("割り当てがデフォルトと同じ名前でも、1つにまとまる", () => {
    const names = presenceNames({
      ...settings,
      projects: [],
      credentials: [{ urlPrefix: "https://github.com/x/", tokenEnv: "GITHUB_TOKEN" }],
    });
    expect(names).toEqual(["BACKLOG_API_KEY", "GITHUB_TOKEN", "GITLAB_TOKEN"]);
  });
});

describe("envPresence", () => {
  it("値が空でないときだけ true。値は結果に入らない", () => {
    const env = {
      GITHUB_TOKEN: "secret-gh",
      GITLAB_TOKEN: "",
      BACKLOG_API_KEY_OTHER_ACME: "secret-bl",
    };
    const result = envPresence(settings, env);
    expect(result).toEqual({
      ok: true,
      value: {
        entries: [
          { name: "BACKLOG_API_KEY", present: false },
          { name: "BACKLOG_API_KEY_ACME", present: false },
          { name: "GITHUB_TOKEN", present: true },
          { name: "GITHUB_TOKEN_ACME", present: false },
          { name: "GITLAB_TOKEN", present: false },
          { name: "GITLAB_TOKEN_ACME", present: false },
          { name: "BACKLOG_API_KEY_OTHER", present: false },
          { name: "BACKLOG_API_KEY_OTHER_ACME", present: true },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/secret/);
  });

  it("名前が200件を超えるときは、調べずに too-many", () => {
    const credentials = Array.from({ length: 100 }, (_, i) => ({
      urlPrefix: `https://github.com/o${String(i)}/`,
      tokenEnv: `T_${String(i)}`,
    }));
    const projects = [{ name: "A", key: "K", sources: ["https://github.com/o/r"] }];
    let reads = 0;
    const env = new Proxy(
      {},
      {
        get: () => {
          reads += 1;
          return "x";
        },
      },
    );
    expect(envPresence({ projects, credentials }, env)).toEqual({
      ok: false,
      errors: [{ path: "", code: "too-many" }],
    });
    expect(reads).toBe(0);
  });

  it("ちょうど200件なら調べる", () => {
    const credentials = Array.from({ length: 197 }, (_, i) => ({
      urlPrefix: `https://github.com/o${String(i)}/`,
      tokenEnv: `T_${String(i)}`,
    }));
    const result = envPresence({ projects: [], credentials }, {});
    expect(result.ok && result.value.entries.length).toBe(200);
  });
});
