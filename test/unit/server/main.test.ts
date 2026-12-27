import { mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Hono } from "hono";
import { main } from "../../../src/server/main";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-main-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function run(env: Record<string, string | undefined>) {
  const lines: string[] = [];
  const listen = vi.fn(() => ({ close: () => Promise.resolve() }));
  const result = main({ env, write: (l) => lines.push(l), listen, webRoot: dir });
  return { result, lines, listen };
}

describe("main", () => {
  it("空のフォルダーで起動すると、app.db ができ、BIND_HOST と PORT で listen する", () => {
    const { result, listen, lines } = run({
      TASK_DB_PATH: join(dir, "app.db"),
      PORT: "9001",
      BIND_HOST: "127.0.0.1",
    });
    expect(result.ok).toBe(true);
    expect(listen).toHaveBeenCalledWith(expect.anything(), { port: 9001, hostname: "127.0.0.1" });
    expect(readFileSync(join(dir, "app.db")).length).toBeGreaterThan(0);
    expect(lines.join("\n")).toContain("起動しました");
    if (result.ok) void result.shutdown();
  });

  it("控えを作り直した起動だけ、ナビゲーションの cacheRebuilt が真になる", async () => {
    const path = join(dir, "app.db");
    // 0002 までの DB(前のバージョンで使っていた DB)から起動する
    const old = openDatabase(path);
    migrate(old, loadMigrations().slice(0, 2));
    old.close();
    const apps: Hono[] = [];
    const start = () => {
      const result = main({
        env: { TASK_DB_PATH: path },
        write: () => undefined,
        listen: (app) => {
          apps.push(app);
          return { close: () => Promise.resolve() };
        },
        webRoot: dir,
      });
      return result;
    };
    const first = start();
    const nav1 = (await (await apps[0]?.request("http://127.0.0.1:8080/api/state"))?.json()) as {
      cacheRebuilt: boolean;
    };
    expect(nav1.cacheRebuilt).toBe(true);
    if (first.ok) await first.shutdown();
    const second = start();
    const nav2 = (await (await apps[1]?.request("http://127.0.0.1:8080/api/state"))?.json()) as {
      cacheRebuilt: boolean;
    };
    expect(nav2.cacheRebuilt).toBe(false);
    if (second.ok) await second.shutdown();
  });

  it("アプリより新しい版の DB では、listen せず、ファイルは1バイトも変わらず、終了コード 1", () => {
    const path = join(dir, "app.db");
    const first = openDatabase(path);
    migrate(first, loadMigrations());
    first.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (99, 'x')").run();
    first.close();
    const before = readFileSync(path);

    const { result, listen, lines } = run({ TASK_DB_PATH: path });
    expect(result).toEqual({ ok: false, exitCode: 1 });
    expect(listen).not.toHaveBeenCalled();
    expect(readFileSync(path).equals(before)).toBe(true);
    expect(lines.join("\n")).toContain("より新しい");
  });

  it("不正な環境変数のときは、変数の名前だけを出して、終了コード 1。値は出さない", () => {
    const { result, listen, lines } = run({
      PORT: "very-secret-port",
      TASK_DB_PATH: join(dir, "app.db"),
    });
    expect(result).toEqual({ ok: false, exitCode: 1 });
    expect(listen).not.toHaveBeenCalled();
    expect(lines.join("\n")).toContain("PORT");
    expect(lines.join("\n")).not.toContain("very-secret-port");
  });

  it("呼び先の上書きの値が外れているときも、名前だけを出して、終了コード 1", () => {
    const { result, listen, lines } = run({
      TASK_DB_PATH: join(dir, "app.db"),
      GITHUB_API_BASE_URL: "http://secret-host.example",
    });
    expect(result).toEqual({ ok: false, exitCode: 1 });
    expect(listen).not.toHaveBeenCalled();
    expect(lines.join("\n")).toContain("GITHUB_API_BASE_URL");
    expect(lines.join("\n")).not.toContain("secret-host");
  });

  it("書けない保存先のときは、理由の種類だけを出して、終了コード 1", () => {
    const { result, listen, lines } = run({ TASK_DB_PATH: join(dir, "no-such-dir", "app.db") });
    expect(result).toEqual({ ok: false, exitCode: 1 });
    expect(listen).not.toHaveBeenCalled();
    expect(lines.join("\n")).toContain("設定の保存先を開けません");
  });

  it("壊れた DB のファイルのときも、起動を断る", () => {
    const path = join(dir, "app.db");
    writeFileSync(path, "this is not a sqlite database at all");
    chmodSync(path, 0o600);
    const { result, listen } = run({ TASK_DB_PATH: path });
    expect(result).toEqual({ ok: false, exitCode: 1 });
    expect(listen).not.toHaveBeenCalled();
  });
});
