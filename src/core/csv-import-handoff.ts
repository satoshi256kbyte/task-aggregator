// CSV の取り込みの画面から設定の画面へ渡す、案件の追加の一時データ(docs/画面構成.md「CSV の取り込みの画面の作り」)。
// 置くのはプロジェクトキーの文字列1つだけ。トークン、設定の値、ファイルの名前は入れない。キーは URL、ログ、外部の要求に入れない。

/** 同じタブの sessionStorage に置くときの名前 */
export const CSV_IMPORT_STORAGE_KEY = "task-multi-tracker:csv-import";

const KEY_FORM = /^[A-Z0-9_]{1,32}$/;

export interface CsvImportHandoff {
  version: 1;
  kind: "csv-import";
  key: string;
}

export type CsvHandoffReading =
  { kind: "none" } | { kind: "invalid" } | { kind: "ok"; handoff: CsvImportHandoff };

export function isHandoffKey(value: unknown): value is string {
  return typeof value === "string" && KEY_FORM.test(value);
}

export function serializeCsvHandoff(handoff: CsvImportHandoff): string {
  return JSON.stringify(handoff);
}

/** 外から来た文字を検査する。値は、結果にもエラーにも入れない */
export function parseCsvHandoff(raw: string | null): CsvHandoffReading {
  if (raw === null) return { kind: "none" };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { kind: "invalid" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { kind: "invalid" };
  }
  const record = value as Record<string, unknown>;
  if (record["version"] !== 1 || record["kind"] !== "csv-import" || !isHandoffKey(record["key"])) {
    return { kind: "invalid" };
  }
  return { kind: "ok", handoff: { version: 1, kind: "csv-import", key: record["key"] } };
}

/** 設定の画面の新しい行に入れる、Backlog の URL のひな形。スペースのホスト名は、利用者が入れる */
export function backlogUrlTemplate(key: string): string {
  return `https://<スペース>/projects/${key}`;
}
