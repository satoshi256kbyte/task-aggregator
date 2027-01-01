// CSV の取り込みの画面とサーバーのやり取り(docs/画面構成.md「CSV の取り込みの API」)。同じサーバーの /api だけを呼ぶ。
import type { CsvImportDecision, CsvImportState, CsvImportUploadErrors } from "../../core/messages";

export interface PickedCsv {
  file: File;
  name: string;
  size: number;
  /** `File.lastModified`(ミリ秒) */
  modified: number;
}

export type StartOutcome =
  | { kind: "started"; state: CsvImportState }
  | { kind: "busy" }
  | { kind: "invalid"; errors: CsvImportUploadErrors["errors"] }
  | { kind: "too-large" }
  | { kind: "failed" };

export type DecideOutcome =
  | { kind: "ok"; state: CsvImportState }
  | { kind: "busy" }
  | { kind: "invalid" }
  | { kind: "failed" };

export interface CsvImportApi {
  /** 取り込みの様子。読めなければ null */
  state: () => Promise<CsvImportState | null>;
  start: (files: readonly PickedCsv[]) => Promise<StartOutcome>;
  decide: (decisions: readonly CsvImportDecision[]) => Promise<DecideOutcome>;
  /** 結果を閉じる */
  close: () => Promise<CsvImportState | null>;
}

export const httpCsvImportApi: CsvImportApi = {
  async state() {
    try {
      const res = await fetch("/api/csv-imports");
      return res.ok ? ((await res.json()) as CsvImportState) : null;
    } catch {
      return null;
    }
  },
  async start(files) {
    const body = new FormData();
    for (const { file } of files) body.append("files", file, file.name);
    for (const { modified } of files) body.append("modified", String(modified));
    let res: Response;
    try {
      res = await fetch("/api/csv-imports", { method: "POST", body });
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 202) return { kind: "started", state: (await res.json()) as CsvImportState };
    if (res.status === 409) return { kind: "busy" };
    if (res.status === 413) return { kind: "too-large" };
    if (res.status === 422) {
      const parsed = (await res.json().catch(() => ({ errors: [] }))) as CsvImportUploadErrors;
      return { kind: "invalid", errors: parsed.errors };
    }
    return { kind: "failed" };
  },
  async decide(decisions) {
    let res: Response;
    try {
      res = await fetch("/api/csv-imports/decisions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decisions }),
      });
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 200) return { kind: "ok", state: (await res.json()) as CsvImportState };
    if (res.status === 409) return { kind: "busy" };
    if (res.status === 422) return { kind: "invalid" };
    return { kind: "failed" };
  },
  async close() {
    try {
      const res = await fetch("/api/csv-imports", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      return res.ok ? ((await res.json()) as CsvImportState) : null;
    } catch {
      return null;
    }
  },
};
