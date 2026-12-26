// 起動の流れ: 環境変数 → DB を開く → マイグレーション → listen。API は呼ばない(docs/全体構成.md「起動」)。
import { fileURLToPath } from "node:url";
import { readApiOverrides, readServerEnv } from "../config/env";
import { lastFetchedAt } from "../db/cache-read";
import { readSettings } from "../db/settings-read";
import type { Db } from "../db/open";
import { emptySyncMemory } from "./board";
import { RefreshJob } from "./refresh-job";
import type { BoardContext } from "./routes/board";
import { RateLimitGate } from "./sync/refresh";
import { loadMigrations, migrate, rebuiltCache } from "../db/migrate";
import type { Migration } from "../db/migrate";
import { openDatabase } from "../db/open";
import { createApp } from "./app";
import { createLogger } from "./log";
import { createShutdown } from "./shutdown";
import type { Shutdown } from "./shutdown";
import type { Hono } from "hono";

export interface Listening {
  close: () => Promise<void>;
}

export interface MainDeps {
  env: Readonly<Record<string, string | undefined>>;
  write: (line: string) => void;
  /** 実際の listen。テストでは作り物を渡す */
  listen: (app: Hono, options: { port: number; hostname: string }) => Listening;
  migrations?: readonly Migration[];
  webRoot?: string;
  shutdownTimeoutMs?: number;
}

export type MainResult =
  | { ok: true; shutdown: Shutdown }
  /** 起動を断った。終了コードは 1 */
  | { ok: false; exitCode: 1 };

/** 設定の保存先を開けないときの理由。パスと例外の文は出さず、種類だけにする */
function reasonOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "unknown";
}

export function main(deps: MainDeps): MainResult {
  // DB を開く前は、既定の3つの名前だけを消す。開いたあとは、設定の割り当ての名前(キー付きも)も消す
  const opened: { db?: Db } = {};
  const logger = createLogger({
    env: deps.env,
    tokenEnvNames: () => (opened.db === undefined ? [] : tokenEnvNamesOf(opened.db)),
    write: deps.write,
  });

  const parsed = readServerEnv(deps.env);
  if (!parsed.ok) {
    logger.error(`環境変数が正しくありません: ${parsed.invalid.join(", ")}`);
    return { ok: false, exitCode: 1 };
  }
  const { port, bindHost, dbPath } = parsed.value;
  const overrides = readApiOverrides(deps.env);
  if (!overrides.ok) {
    logger.error(`環境変数が正しくありません: ${overrides.invalid.join(", ")}`);
    return { ok: false, exitCode: 1 };
  }

  let db;
  try {
    db = openDatabase(dbPath);
  } catch (error) {
    logger.error(
      `設定の保存先を開けません(${reasonOf(error)})。TASK_DB_PATH の場所に書けるか確かめてください`,
    );
    return { ok: false, exitCode: 1 };
  }

  let result;
  try {
    result = migrate(db, deps.migrations ?? loadMigrations());
  } catch (error) {
    logger.error(`マイグレーションに失敗しました(${reasonOf(error)})`);
    db.close();
    return { ok: false, exitCode: 1 };
  }
  if (!result.ok) {
    logger.error(
      `設定の保存先の版(${String(result.dbVersion)})が、アプリの版(${String(result.appVersion)})より新しいため、起動しません。新しいイメージで起動してください`,
    );
    db.close();
    return { ok: false, exitCode: 1 };
  }

  const webRoot = deps.webRoot ?? fileURLToPath(new URL("./web/", import.meta.url));
  opened.db = db;
  const board: BoardContext = {
    memory: emptySyncMemory(),
    job: new RefreshJob({
      now: () => new Date(),
      initialGeneration: lastFetchedAt(db),
      onUnexpected: (error) => {
        logger.error(error instanceof Error ? `${error.name}: ${error.message}` : "unknown");
      },
    }),
    gate: new RateLimitGate(),
    cacheRebuilt: rebuiltCache(result),
  };
  const app = createApp({
    db,
    webRoot,
    logger,
    env: deps.env,
    board,
    apiOverrides: overrides.value,
  });
  const listening = deps.listen(app, { port, hostname: bindHost });
  logger.info(`起動しました(${bindHost}:${String(port)})`);

  const shutdown = createShutdown({
    // 裏の更新が控えを書いている途中で DB を閉じないよう、終わるのを待つ(待ち時間は timeoutMs の中)
    closeServer: async () => {
      await listening.close();
      await board.job.whenIdle();
    },
    db,
    timeoutMs: deps.shutdownTimeoutMs ?? 9000,
    log: (message) => {
      logger.error(message);
    },
  });
  return { ok: true, shutdown };
}

/** 設定の割り当ての環境変数の名前。キーのある案件の `_<キー>` 付きの名前も入れる */
function tokenEnvNamesOf(db: Db): string[] {
  const { settings } = readSettings(db);
  const keys = settings.projects.flatMap((p) => (p.key === undefined ? [] : [p.key]));
  const bases = [
    "BACKLOG_API_KEY",
    "GITHUB_TOKEN",
    "GITLAB_TOKEN",
    ...settings.credentials.map((c) => c.tokenEnv),
  ];
  return bases.flatMap((name) => [name, ...keys.map((key) => `${name}_${key}`)]);
}
