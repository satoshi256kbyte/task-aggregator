import { describe, expect, it } from "vitest";
import { collectSecrets, createLogger, redact } from "../../../src/server/log";

describe("collectSecrets", () => {
  it("既定の3つと、渡された名前の環境変数の値を集める。空とないものは数えない", () => {
    const env = {
      GITHUB_TOKEN: "gh-secret",
      GITLAB_TOKEN: "",
      BACKLOG_API_KEY: "bl-secret",
      CUSTOM_TOKEN: "custom-secret",
      OTHER: "not-a-token",
    };
    expect(collectSecrets(env, ["CUSTOM_TOKEN", "MISSING"]).sort()).toEqual(
      ["bl-secret", "custom-secret", "gh-secret"].sort(),
    );
  });
});

describe("redact", () => {
  it("値が複数回出ても、すべて *** にする", () => {
    expect(redact("a gh-secret b gh-secret c", ["gh-secret"])).toBe("a *** b *** c");
  });

  it("別の値を含む長い値は、長いほうを先に置き換える", () => {
    expect(redact("key=abc-long", ["abc", "abc-long"])).toBe("key=***");
  });

  it("空の値は数えない", () => {
    expect(redact("hello", [""])).toBe("hello");
  });
});

describe("createLogger", () => {
  it("出す前に、いまの環境変数のトークンの値を消す", () => {
    const lines: string[] = [];
    const env: Record<string, string | undefined> = { GITHUB_TOKEN: "gh-secret" };
    const logger = createLogger({
      env,
      tokenEnvNames: () => ["CUSTOM_TOKEN"],
      write: (l) => lines.push(l),
    });
    logger.error("failed with gh-secret");
    env["CUSTOM_TOKEN"] = "custom-secret";
    logger.info("custom-secret leaked?");
    expect(lines).toEqual(["failed with ***", "*** leaked?"]);
  });
});
