// CSV の一括取り込みの E2E の共通の手順(docs/品質.md)。CSV はテストの中で作り、ファイルは置かない。
// 課題の取り込み先は、テストごとに変えたホスト名で分け、共有の DB の別のテストと重ならないようにする。
import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { CsvImportState } from "../../../src/core/messages";
import { csvOfKey } from "../../helpers/backlog-csv";
import { unique } from "../edit-settings/support";

export interface CsvPart {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** 決まったキーと番号の CSV。題名は `<題名の頭> <番号>` */
export function csvPart(name: string, key: string, numbers: number[], title = "課題"): CsvPart {
  return { name, mimeType: "text/csv", buffer: csvOfKey(key, numbers, title) };
}

/** テストごとに変える Backlog のホスト名 */
export function uniqueHost(): string {
  return `${unique("t")
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]/g, "")}.backlog.com`;
}

export const importsInput = (page: Page) => page.locator("input[type=file]");

export async function openImport(page: Page): Promise<void> {
  await page.goto("/csv-import");
  await page.getByRole("heading", { level: 2, name: "CSV の取り込み" }).waitFor();
}

export const startButton = (page: Page) =>
  page.getByRole("button", { name: "取り込みを始める", exact: true });

/** 取り込みが終わる(進んでいる表示が「結果」になる)のを待つ */
export async function waitFinished(page: Page): Promise<void> {
  await expect(page.locator(".csv-progress h3")).toContainText("取り込みの結果", {
    timeout: 20_000,
  });
}

export async function importState(request: APIRequestContext): Promise<CsvImportState> {
  return (await (await request.get("/api/csv-imports")).json()) as CsvImportState;
}

/** 取り込みが終わるまで、API で待つ */
export async function waitIdle(request: APIRequestContext): Promise<CsvImportState> {
  await expect
    .poll(async () => (await importState(request)).running, { timeout: 20_000 })
    .toBe(false);
  return importState(request);
}

/** ほかのテストへ結果や選択待ちを残さない */
export async function cleanImports(request: APIRequestContext): Promise<void> {
  await waitIdle(request);
  await request.delete("/api/csv-imports", { data: {} });
}

/** サーバーへ直接 multipart で渡す(更新時刻を指定できる) */
export async function postCsvs(
  request: APIRequestContext,
  files: { part: CsvPart; modified: number }[],
) {
  const form = new FormData();
  for (const { part } of files) {
    form.append(
      "files",
      new Blob([new Uint8Array(part.buffer)], { type: part.mimeType }),
      part.name,
    );
  }
  for (const { modified } of files) form.append("modified", String(modified));
  return request.post("/api/csv-imports", { multipart: form });
}

/** 行のテキスト(ファイルごとの状態の表) */
export const resultRow = (page: Page, name: string) =>
  page.locator(".csv-results tbody tr").filter({
    has: page.locator("td:first-child", {
      hasText: new RegExp(`^${name.replaceAll(".", "\\.")}$`),
    }),
  });

/** 課題の一覧の題名を、API で読む(案件の範囲) */
export async function taskTitles(request: APIRequestContext, project: string): Promise<string[]> {
  const res = await request.get(`/api/state?project=${encodeURIComponent(project)}`);
  const body = (await res.json()) as { tasks: { title: string }[] };
  return body.tasks.map((task) => task.title).sort();
}
