// 起動の流れ: 環境変数 → DB を開く → マイグレーション → listen。API は呼ばない(docs/全体構成.md「起動」)。
import { fileURLToPath } from "node:url";
import { readServerEnv } from "../config/env";
import { loadMigrations, migrate } from "../db/migrate";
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
  const logger = createLogger({ env: deps.env, tokenEnvNames: () => [], write: deps.write });

  const parsed = readServerEnv(deps.env);
  if (!parsed.ok) {
    logger.error(`環境変数が正しくありません: ${parsed.invalid.join(", ")}`);
    return { ok: false, exitCode: 1 };
  }
  const { port, bindHost, dbPath } = parsed.value;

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
  const app = createApp({ db, webRoot, logger, env: deps.env });
  const listening = deps.listen(app, { port, hostname: bindHost });
  logger.info(`起動しました(${bindHost}:${String(port)})`);

  const shutdown = createShutdown({
    closeServer: () => listening.close(),
    db,
    timeoutMs: deps.shutdownTimeoutMs ?? 9000,
    log: (message) => {
      logger.error(message);
    },
  });
  return { ok: true, shutdown };
}
