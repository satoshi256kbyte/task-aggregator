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

/** API の呼び先の上書き(docs/外部API.md「呼び先の上書き」)。E2E で偽のサーバーへ向けるための、唯一の入口 */
export interface ApiOverrides {
  backlog?: string;
  githubRest?: string;
  githubGraphql?: string;
  gitlab?: string;
  /** `gitlab` の末尾の `/api/v4` を `/api/graphql` に替えたもの */
  gitlabGraphql?: string;
}

export type ApiOverridesResult =
  | { ok: true; value: ApiOverrides }
  /** 不正だった環境変数の名前だけを持つ。値は持たない */
  | { ok: false; invalid: string[] };

const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost"]);

/** 末尾の `/`、ユーザー情報、クエリ、断片のない URL。`https://` か、ローカルの `http://` だけ */
function isApiBase(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  const schemeOk =
    url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTNAMES.has(url.hostname));
  return (
    schemeOk &&
    url.username === "" &&
    url.password === "" &&
    url.search === "" &&
    url.hash === "" &&
    !value.endsWith("/") &&
    !value.includes("?") &&
    !value.includes("#")
  );
}

const GITLAB_REST_SUFFIX = "/api/v4";

export function readApiOverrides(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ApiOverridesResult {
  const invalid: string[] = [];
  const value: ApiOverrides = {};
  const read = (name: string): string | undefined => {
    const raw = env[name];
    if (raw === undefined || raw === "") return undefined;
    if (isApiBase(raw)) return raw;
    invalid.push(name);
    return undefined;
  };
  const backlog = read("BACKLOG_API_BASE_URL");
  if (backlog !== undefined) value.backlog = backlog;
  const githubRest = read("GITHUB_API_BASE_URL");
  if (githubRest !== undefined) value.githubRest = githubRest;
  const githubGraphql = read("GITHUB_GRAPHQL_URL");
  if (githubGraphql !== undefined) value.githubGraphql = githubGraphql;
  const gitlab = read("GITLAB_API_BASE_URL");
  if (gitlab !== undefined) {
    if (gitlab.endsWith(GITLAB_REST_SUFFIX)) {
      value.gitlab = gitlab;
      value.gitlabGraphql = `${gitlab.slice(0, -GITLAB_REST_SUFFIX.length)}/api/graphql`;
    } else {
      invalid.push("GITLAB_API_BASE_URL");
    }
  }
  return invalid.length > 0 ? { ok: false, invalid } : { ok: true, value };
}
