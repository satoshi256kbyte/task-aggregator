// 設定を保存する前の検査(docs/データ構造.md「設定(SQLite)」、docs/画面構成.md「HTTP API」)。
// 落ちたものは全部、場所(JSON ポインター)と種類の名前だけで返す。入力した文字列は、結果に入れない。
import { normalizeKey } from "../core/assignee";
import type { SettingsDocument, ValidationIssue } from "../core/messages";
import { parseAllowedUrl, parseCredentialRule, parseSource, PROJECT_KEY } from "./settings";
import type { CredentialRule } from "./settings";

export type ValidateResult =
  { ok: true; value: SettingsDocument } | { ok: false; errors: ValidationIssue[] };

const MAX_ROWS = 1000;
const MAX_NAME = 100;
const MAX_STRING = 4096;

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function charLength(text: string): number {
  return Array.from(text).length;
}

/** `JSON.parse` した値を受け取る。`revision` は呼び出し側が外してから渡す */
export function validateSettings(input: unknown): ValidateResult {
  const errors: ValidationIssue[] = [];
  const add = (path: string, code: string): void => {
    errors.push({ path, code });
  };
  if (!isRecord(input)) return { ok: false, errors: [{ path: "", code: "invalid-type" }] };

  for (const key of Object.keys(input)) {
    if (!["projects", "credentials", "members"].includes(key)) add(`/${key}`, "unknown-field");
  }
  const array = (name: string): unknown[] | null => {
    const value = input[name];
    if (value === undefined) {
      add(`/${name}`, "required");
      return null;
    }
    if (!Array.isArray(value)) {
      add(`/${name}`, "invalid-type");
      return null;
    }
    if (value.length > MAX_ROWS) {
      add(`/${name}`, "too-many");
      return null;
    }
    return value as unknown[];
  };

  const projects = array("projects");
  const credentials = array("credentials");
  const members = array("members");

  // 取得元の service の決め方に、トークンの割り当て(service)を使うので、先に形の合う行を集める
  const rules: CredentialRule[] = [];
  const seenPrefixes = new Set<string>();
  credentials?.forEach((row, index) => {
    const base = `/credentials/${String(index)}`;
    const rule = validateCredential(row, base, add);
    if (rule === null) return;
    if (seenPrefixes.has(rule.urlPrefix)) add(`${base}/urlPrefix`, "duplicate");
    seenPrefixes.add(rule.urlPrefix);
    rules.push(rule);
  });
  if (projects !== null) validateProjects(projects, rules, add);
  if (members !== null) validateMembers(members, add);

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: input as unknown as SettingsDocument };
}

type Add = (path: string, code: string) => void;

function checkUnknown(row: Json, known: readonly string[], base: string, add: Add): void {
  for (const key of Object.keys(row)) {
    if (!known.includes(key)) add(`${base}/${key}`, "unknown-field");
  }
}

function validateCredential(row: unknown, base: string, add: Add): CredentialRule | null {
  if (!isRecord(row)) {
    add(base, "invalid-type");
    return null;
  }
  checkUnknown(row, ["urlPrefix", "service", "tokenEnv"], base, add);
  const before = {
    urlPrefix: row["urlPrefix"],
    tokenEnv: row["tokenEnv"],
    service: row["service"],
  };
  let ok = true;
  const urlPrefix = before.urlPrefix;
  if (
    typeof urlPrefix !== "string" ||
    urlPrefix.length > MAX_STRING ||
    parseCredentialRule({ urlPrefix, tokenEnv: "X" }) === null
  ) {
    add(`${base}/urlPrefix`, "invalid-url");
    ok = false;
  }
  const tokenEnv = before.tokenEnv;
  if (
    typeof tokenEnv !== "string" ||
    !/^[A-Z0-9_]+$/.test(tokenEnv) ||
    tokenEnv.length > MAX_NAME
  ) {
    add(`${base}/tokenEnv`, "invalid-token-env");
    ok = false;
  }
  const service = before.service;
  if (
    service !== undefined &&
    service !== "backlog" &&
    service !== "github" &&
    service !== "gitlab"
  ) {
    add(`${base}/service`, "invalid-service");
    ok = false;
  }
  return ok ? parseCredentialRule(row) : null;
}

function validateProjects(projects: unknown[], rules: readonly CredentialRule[], add: Add): void {
  const names = new Set<string>();
  const keys = new Set<string>();
  projects.forEach((project, index) => {
    const base = `/projects/${String(index)}`;
    if (!isRecord(project)) {
      add(base, "invalid-type");
      return;
    }
    checkUnknown(project, ["name", "key", "sources"], base, add);

    const name = project["name"];
    if (typeof name !== "string" || charLength(name) < 1 || charLength(name) > MAX_NAME) {
      add(`${base}/name`, "invalid-name");
    } else if (names.has(name)) {
      add(`${base}/name`, "duplicate");
    } else {
      names.add(name);
    }

    const key = project["key"];
    if (key !== undefined) {
      if (typeof key !== "string" || !PROJECT_KEY.test(key)) add(`${base}/key`, "invalid-key");
      else if (keys.has(key)) add(`${base}/key`, "duplicate");
      else keys.add(key);
    }

    const sources = project["sources"];
    if (!Array.isArray(sources)) {
      add(`${base}/sources`, sources === undefined ? "required" : "invalid-type");
    } else if (sources.length === 0) {
      add(`${base}/sources`, "required");
    } else if (sources.length > MAX_ROWS) {
      add(`${base}/sources`, "too-many");
    } else {
      (sources as unknown[]).forEach((source, i) => {
        validateSource(source, `${base}/sources/${String(i)}`, rules, add);
      });
    }
  });
}

function validateSource(
  raw: unknown,
  base: string,
  rules: readonly CredentialRule[],
  add: Add,
): void {
  if (typeof raw !== "string" && !isRecord(raw)) {
    add(base, "invalid-type");
    return;
  }
  const object = isRecord(raw) ? raw : null;
  if (object !== null) checkUnknown(object, ["url", "startField", "dueField", "csv"], base, add);
  const urlText = typeof raw === "string" ? raw : object?.["url"];
  if (typeof urlText !== "string" || urlText.length > MAX_STRING) {
    add(typeof raw === "string" ? base : `${base}/url`, "invalid-url");
    return;
  }
  for (const field of ["startField", "dueField"]) {
    const value = object?.[field];
    if (value !== undefined && (typeof value !== "string" || value.length > MAX_NAME)) {
      add(`${base}/${field}`, "invalid-field");
    }
  }
  const csv = object?.["csv"];
  if (csv !== undefined) {
    // コンテナの中の絶対パスの .csv だけ(docs/データ構造.md)。形はサービスの判定より前に見る
    const shapeOk =
      typeof csv === "string" &&
      csv.startsWith("/") &&
      csv.toLowerCase().endsWith(".csv") &&
      csv.length <= MAX_STRING;
    if (!shapeOk) {
      add(`${base}/csv`, "invalid-csv");
      return;
    }
  }
  const urlPlace = typeof raw === "string" ? base : `${base}/url`;
  if (parseAllowedUrl(urlText) === null) {
    add(urlPlace, "invalid-url");
    return;
  }
  // csv を書いた取得元は、Backlog の URL の形だけで Backlog と決める(独自のドメインでも使える)
  if (parseSource(object ?? urlText, rules) !== null) return;
  if (csv !== undefined && parseSource({ ...object, csv: undefined }, rules) !== null) {
    // csv を外すと読める URL。csv を付けられない取得元(Backlog 以外)に付けている
    add(`${base}/csv`, "invalid-csv");
    return;
  }
  add(urlPlace, "invalid-url");
}

function validateMembers(members: unknown[], add: Add): void {
  const names = new Set<string>();
  members.forEach((member, index) => {
    const base = `/members/${String(index)}`;
    if (!isRecord(member)) {
      add(base, "invalid-type");
      return;
    }
    checkUnknown(member, ["name", "accounts"], base, add);
    const name = member["name"];
    if (typeof name !== "string" || charLength(name) < 1 || charLength(name) > MAX_NAME) {
      add(`${base}/name`, "invalid-name");
    } else if (names.has(name)) {
      add(`${base}/name`, "duplicate");
    } else {
      names.add(name);
    }
    const accounts = member["accounts"];
    if (!Array.isArray(accounts) || accounts.length === 0) {
      add(
        `${base}/accounts`,
        accounts === undefined || Array.isArray(accounts) ? "required" : "invalid-type",
      );
      return;
    }
    if (accounts.length > MAX_ROWS) {
      add(`${base}/accounts`, "too-many");
      return;
    }
    (accounts as unknown[]).forEach((account, i) => {
      if (
        typeof account !== "string" ||
        account.length > MAX_STRING ||
        normalizeKey(account) === ""
      ) {
        add(`${base}/accounts/${String(i)}`, "invalid-account");
      }
    });
  });
}
