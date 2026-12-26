// process.env を読む唯一の場所(constitution I、docs/セキュリティ.md)。
// 他のモジュールは、ここから受け取ったトークンだけを使う。
import { isIP } from "node:net";
import { isAbsolute } from "node:path";
import { defaultServiceForHostname, findCredentialRule } from "./settings";
import type { CredentialRule, ResolvedSource } from "./settings";

export type TokenLookup =
  /** `envName` は実際に使った名前、`baseEnvName` は `_<キー>` を付ける前の名前 */
  | { kind: "token"; token: string; envName: string; baseEnvName: string }
  /** 環境変数がない。探した名前の並びだけを持ち、値は持たない */
  | { kind: "missing"; envNames: string[] }
  /** 当てはまる行もデフォルトもない(設定が足りない) */
  | { kind: "noRule" };

const DEFAULT_TOKEN_ENV = {
  backlog: "BACKLOG_API_KEY",
  github: "GITHUB_TOKEN",
  gitlab: "GITLAB_TOKEN",
} as const;

/**
 * 取得元に送るトークンを選ぶ。`credentials` の urlPrefix に合う行(一番長いもの)の環境変数を元の名前とし、
 * 行がなければ、デフォルトのホストのデフォルトの環境変数を使う。案件に `key` があれば、`_<キー>` 付きの名前を先に探す。
 * 値が空の文字列の名前は、ないものとして飛ばす。
 */
export function lookupToken(
  source: Pick<ResolvedSource, "service" | "url">,
  rules: readonly CredentialRule[],
  projectKey?: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): TokenLookup {
  const baseEnvName = tokenEnvName(source, rules);
  if (baseEnvName === null) return { kind: "noRule" };
  const envNames =
    projectKey === undefined ? [baseEnvName] : [`${baseEnvName}_${projectKey}`, baseEnvName];
  for (const envName of envNames) {
    const token = env[envName];
    if (token !== undefined && token !== "") return { kind: "token", token, envName, baseEnvName };
  }
  return { kind: "missing", envNames };
}

function tokenEnvName(
  source: Pick<ResolvedSource, "service" | "url">,
  rules: readonly CredentialRule[],
): string | null {
  const rule = findCredentialRule(source.url, rules);
  if (rule !== null) return rule.tokenEnv;
  const hostname = new URL(source.url).hostname;
  return defaultServiceForHostname(hostname) === source.service
    ? DEFAULT_TOKEN_ENV[source.service]
    : null;
}

/** 環境変数に値があるか。値は返さない(FR-013)。空文字は「ない」 */
export function hasValue(
  name: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const value = env[name];
  return value !== undefined && value !== "";
}

export interface ServerEnv {
  port: number;
  bindHost: string;
  dbPath: string;
}

export type ServerEnvResult =
  | { ok: true; value: ServerEnv }
  /** 不正だった環境変数の名前だけを持つ。値は持たない(トークンのように扱うため) */
  | { ok: false; invalid: string[] };

const HOSTNAME = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;

/**
 * コンテナの起動の設定を、環境変数から読む。空の文字列は、ないものとして既定を使う。
 * 不正なものは、名前だけを返して値を返さない(docs/データ構造.md「環境変数」)。
 */
export function readServerEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ServerEnvResult {
  const invalid: string[] = [];
  const get = (name: string): string | undefined => {
    const value = env[name];
    return value === undefined || value === "" ? undefined : value;
  };

  let port = 8080;
  const rawPort = get("PORT");
  if (rawPort !== undefined) {
    const parsed = /^[0-9]{1,5}$/.test(rawPort) ? Number(rawPort) : 0;
    if (parsed >= 1 && parsed <= 65535) port = parsed;
    else invalid.push("PORT");
  }

  let bindHost = "0.0.0.0";
  const rawHost = get("BIND_HOST");
  if (rawHost !== undefined) {
    if (isIP(rawHost) !== 0 || HOSTNAME.test(rawHost)) bindHost = rawHost;
    else invalid.push("BIND_HOST");
  }

  let dbPath = "/data/app.db";
  const rawPath = get("TASK_DB_PATH");
  if (rawPath !== undefined) {
    if (isAbsolute(rawPath) && !rawPath.includes("\0")) dbPath = rawPath;
    else invalid.push("TASK_DB_PATH");
  }

  return invalid.length > 0
    ? { ok: false, invalid }
    : { ok: true, value: { port, bindHost, dbPath } };
}
