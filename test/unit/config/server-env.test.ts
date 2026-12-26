import { describe, expect, it } from "vitest";
import { readServerEnv } from "../../../src/config/env";

describe("readServerEnv", () => {
  it("何も渡さなければ、イメージの既定になる", () => {
    expect(readServerEnv({})).toEqual({
      ok: true,
      value: { port: 8080, bindHost: "0.0.0.0", dbPath: "/data/app.db" },
    });
  });

  it("空の文字列は、ないものとして既定を使う", () => {
    expect(readServerEnv({ PORT: "", BIND_HOST: "", TASK_DB_PATH: "" })).toEqual({
      ok: true,
      value: { port: 8080, bindHost: "0.0.0.0", dbPath: "/data/app.db" },
    });
  });

  it("渡された値を使う", () => {
    expect(
      readServerEnv({ PORT: "9090", BIND_HOST: "127.0.0.1", TASK_DB_PATH: "/tmp/x/app.db" }),
    ).toEqual({
      ok: true,
      value: { port: 9090, bindHost: "127.0.0.1", dbPath: "/tmp/x/app.db" },
    });
  });

  it.each(["0", "65536", "-1", "80.5", "abc", "８０８０", " 80", "1e3"])(
    "PORT が %s のときは、変数の名前だけを示して断る",
    (port) => {
      expect(readServerEnv({ PORT: port })).toEqual({ ok: false, invalid: ["PORT"] });
    },
  );

  it.each(["has space", "a/b", "http://x", "::zz"])(
    "BIND_HOST が %s のときは、変数の名前だけを示して断る",
    (host) => {
      expect(readServerEnv({ BIND_HOST: host })).toEqual({ ok: false, invalid: ["BIND_HOST"] });
    },
  );

  it.each(["::", "::1", "0.0.0.0", "localhost", "app-1.local"])(
    "BIND_HOST が %s のときは使える",
    (host) => {
      expect(readServerEnv({ BIND_HOST: host })).toMatchObject({ ok: true });
    },
  );

  it("TASK_DB_PATH が絶対パスでないときは断る", () => {
    expect(readServerEnv({ TASK_DB_PATH: "data/app.db" })).toEqual({
      ok: false,
      invalid: ["TASK_DB_PATH"],
    });
  });

  it("不正なものを、全部の名前で示す。値は結果に入れない", () => {
    const result = readServerEnv({ PORT: "secret-port", BIND_HOST: "a b", TASK_DB_PATH: "x" });
    expect(result).toEqual({ ok: false, invalid: ["PORT", "BIND_HOST", "TASK_DB_PATH"] });
    expect(JSON.stringify(result)).not.toContain("secret-port");
  });
});
