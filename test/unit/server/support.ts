import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";
import { createApp } from "../../../src/server/app";
import type { AppOptions } from "../../../src/server/app";
import { createLogger } from "../../../src/server/log";

export interface TestApp {
  app: ReturnType<typeof createApp>;
  db: Db;
  dir: string;
  webRoot: string;
  /** ログに出した行 */
  lines: string[];
  close: () => void;
}

export const BASE = "http://127.0.0.1:8080";

export function makeApp(
  options: Partial<Pick<AppOptions, "auth" | "board">> & {
    env?: Record<string, string | undefined>;
  } = {},
): TestApp {
  const dir = mkdtempSync(join(tmpdir(), "tmt-server-"));
  const webRoot = join(dir, "web");
  mkdirSync(join(webRoot, "assets"), { recursive: true });
  writeFileSync(join(webRoot, "index.html"), "<!doctype html><title>shell</title>");
  writeFileSync(join(webRoot, "assets", "app-abc123.js"), "console.log(1)");

  const db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
  const lines: string[] = [];
  const logger = createLogger({
    env: options.env ?? {},
    tokenEnvNames: () => [],
    write: (line) => lines.push(line),
  });
  const app = createApp({
    env: options.env ?? {},
    db,
    webRoot,
    logger,
    ...(options.auth === undefined ? {} : { auth: options.auth }),
    ...(options.board === undefined ? {} : { board: options.board }),
  });
  return {
    app,
    db,
    dir,
    webRoot,
    lines,
    close: () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const json = (body: unknown, init: RequestInit = {}): RequestInit => ({
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  ...init,
});
