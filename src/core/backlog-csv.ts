// Backlog の CSV を課題にする純粋な関数(docs/外部API.md「Backlog の CSV」)。ファイルは読まない。
import { parse } from "csv-parse/sync";
import { cleanAssignees, cleanMilestones, cleanTags } from "./normalize";
import { MAX_REFS, extractRefs } from "./refs";
import type { Task } from "./types";

export interface CsvSource {
  host: string;
  projectKey: string;
}

export type CsvRow = Record<string, string>;

export interface ParsedCsv {
  tasks: Task[];
  /** 検査で飛ばした行の数 */
  skipped: number;
}

const REQUIRED = [
  "キー",
  "件名",
  "状態ID",
  "状態",
  "担当者",
  "開始日",
  "期限日",
  "更新日",
] as const;
/** コメントの列は 200 件まで(公式の上限) */
const MAX_COMMENTS = 200;
const COMMENT_COLUMN = /^コメント([1-9][0-9]*)$/;
const KEY_FORM = /^([A-Z][A-Z0-9_]*)-([0-9]+)$/;
/** 親課題の列。両方あるときは、親課題キーを先に使う */
const PARENT_COLUMNS = ["親課題キー", "親課題"] as const;
const DATE = /^([0-9]{4})\/([0-9]{2})\/([0-9]{2})$/;
const DATE_TIME = /^([0-9]{4})\/([0-9]{2})\/([0-9]{2}) ([0-9]{2}):([0-9]{2})$/;
const CLOSED_STATUS_ID = 4;
/** データ行(ヘッダーを除く)の上限 */
export const MAX_DATA_ROWS = 10_000;

/** UTF-8 で読み、読めなければ Shift_JIS で読む。先頭の BOM は外す */
export function decodeCsv(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("shift_jis").decode(bytes);
  }
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

/** 値の中の文字の `\n` を改行に戻す */
function unescapeNewlines(value: string): string {
  return value.replaceAll("\\n", "\n");
}

function validDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** `YYYY/MM/DD` を `YYYY-MM-DD` にする。決まった形でなければ null */
function toDay(value: string): string | null {
  const match = DATE.exec(value);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (!validDate(year, month, day)) return null;
  return `${match[1] ?? ""}-${match[2] ?? ""}-${match[3] ?? ""}`;
}

/** `YYYY/MM/DD HH:MM` を、PC の時差の時刻として読み、ISO 8601 にする。決まった形でなければ null */
function toInstant(value: string): string | null {
  const match = DATE_TIME.exec(value);
  if (match === null) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (!validDate(year, month, day) || hour > 23 || minute > 59) return null;
  return new Date(year, month - 1, day, hour, minute).toISOString();
}

/** 親課題の列の値を、同じプロジェクトの課題の id にする。空、形が違う、別のプロジェクトは null */
function parentIdOf(row: CsvRow, source: CsvSource): string | null {
  for (const column of PARENT_COLUMNS) {
    const value = (row[column] ?? "").trim();
    if (value === "") continue;
    const match = KEY_FORM.exec(value);
    return match !== null && match[1] === source.projectKey
      ? `backlog:${source.host}/${value}`
      : null;
  }
  return null;
}

/** 1行を課題にする。検査に通らなければ "skip"(値は持たない) */
export function rowToTask(row: CsvRow, source: CsvSource): Task | "skip" {
  const key = row["キー"] ?? "";
  const keyMatch = KEY_FORM.exec(key);
  if (keyMatch === null || keyMatch[1] !== source.projectKey) return "skip";
  const title = unescapeNewlines(row["件名"] ?? "");
  if (title === "") return "skip";
  const statusText = row["状態ID"] ?? "";
  if (!/^[0-9]+$/.test(statusText)) return "skip";
  const updatedAt = toInstant(row["更新日"] ?? "");
  if (updatedAt === null) return "skip";
  const startText = row["開始日"] ?? "";
  const dueText = row["期限日"] ?? "";
  const start = startText === "" ? null : toDay(startText);
  const due = dueText === "" ? null : toDay(dueText);
  if ((startText !== "" && start === null) || (dueText !== "" && due === null)) return "skip";

  const id = `backlog:${source.host}/${key}`;
  const assignee = row["担当者"] ?? "";
  const commentRefs: string[] = [];
  const seen = new Set<string>();
  for (let n = 1; n <= MAX_COMMENTS; n += 1) {
    const comment = row[`コメント${String(n)}`];
    if (comment === undefined || comment === "") continue;
    for (const ref of extractRefs(unescapeNewlines(comment), id)) {
      if (seen.has(ref) || commentRefs.length >= MAX_REFS) continue;
      seen.add(ref);
      commentRefs.push(ref);
    }
  }
  return {
    id,
    kind: "issue",
    service: "backlog",
    title,
    status: row["状態"] ?? "",
    closed: Number(statusText) === CLOSED_STATUS_ID,
    parentId: parentIdOf(row, source),
    // 完了日の列はないので、API と同じく null(010 の plan)
    closedAt: null,
    assignees: cleanAssignees([assignee]),
    // 複数の値の区切りは公式で確かめられていないので、列の値をそのまま1つとして扱う(docs/外部API.md)
    tags: cleanTags([row["カテゴリー名"] ?? ""]),
    milestones: cleanMilestones([row["マイルストーン"] ?? ""]),
    start,
    due,
    url: `https://${source.host}/view/${key}`,
    updatedAt,
    refs: extractRefs(`${title}\n${unescapeNewlines(row["詳細"] ?? "")}`, id),
    commentRefs,
    review: null,
  };
}

/** 読んだ CSV。プロジェクトキーが決まらない取り込み先に、課題へ変える前の形で持つ(課題はホスト名で決まるため) */
export interface CsvTable {
  header: string[];
  /** ヘッダーを除く行 */
  rows: string[][];
}

/** 文字列を表にする。形が違えば "shape"、データ行が上限を超えれば "tooManyRows" */
export function readCsvTable(text: string): CsvTable | "shape" | "tooManyRows" {
  let records: string[][];
  try {
    const parsed: unknown = parse(text, {
      relax_column_count: true,
      skip_empty_lines: true,
      bom: true,
    });
    records = parsed as string[][];
  } catch {
    return "shape";
  }
  const header = records[0];
  if (header === undefined || REQUIRED.some((name) => !header.includes(name))) return "shape";
  const rows = records.slice(1);
  if (rows.length > MAX_DATA_ROWS) return "tooManyRows";
  return { header, rows };
}

/** 表の `キー` の列の値。列がなければ空 */
export function keyColumnOf(table: CsvTable): string[] {
  const index = table.header.indexOf("キー");
  return index < 0 ? [] : table.rows.map((cells) => cells[index] ?? "");
}

/** `キー` の列の値から、一番多いプロジェクトキーを決める(形の違う値は数えない)。同数なら辞書順で先。決まらなければ null */
export function detectProjectKey(keys: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of keys) {
    const match = KEY_FORM.exec(value);
    if (match?.[1] === undefined) continue;
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [key, count] of counts) {
    if (count > bestCount || (count === bestCount && best !== null && key < best)) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

/** 表を課題にする。使える行が1行もなければ "shape" */
export function tableToTasks(table: CsvTable, source: CsvSource): ParsedCsv | "shape" {
  const { header, rows: dataRows } = table;
  if (dataRows.length === 0) return { tasks: [], skipped: 0 };

  const columns = header.map((name, index) => ({ name, index }));
  const byId = new Map<string, Task>();
  let skipped = 0;
  for (const cells of dataRows) {
    const row: CsvRow = {};
    for (const { name, index } of columns) {
      const comment = COMMENT_COLUMN.exec(name);
      if (comment !== null && Number(comment[1]) > MAX_COMMENTS) continue;
      row[name] = cells[index] ?? "";
    }
    const task = rowToTask(row, source);
    if (task === "skip") {
      skipped += 1;
      continue;
    }
    const earlier = byId.get(task.id);
    if (earlier === undefined || earlier.updatedAt < task.updatedAt) byId.set(task.id, task);
  }
  if (byId.size === 0) return "shape";
  // CSV にない課題と自分自身は親にしない。表示の段階でも親不在は最上位にするが、控えには取れた親だけを入れる
  const tasks = [...byId.values()].map((task) =>
    task.parentId === null || task.parentId === task.id || !byId.has(task.parentId)
      ? { ...task, parentId: null }
      : task,
  );
  return { tasks, skipped };
}

/** 文字列を課題にする。形が違えば "shape"、データ行が上限を超えれば "tooManyRows" */
export function parseBacklogCsv(
  text: string,
  source: CsvSource,
): ParsedCsv | "shape" | "tooManyRows" {
  const table = readCsvTable(text);
  if (table === "shape" || table === "tooManyRows") return table;
  return tableToTasks(table, source);
}
