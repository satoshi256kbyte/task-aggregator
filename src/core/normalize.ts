// 3サービスの課題を、共通の Task にそろえる(docs/データ構造.md「共通のタスク」)。
import type { Service, Task, TaskKind } from "./types";

/** アダプターが元の API の値から取り出した、そろえる前の課題 */
export interface RawTask {
  id: string;
  kind: TaskKind;
  service: Service;
  title: string;
  status: string;
  closed: boolean;
  /** 親課題の Task.id。なければ null か省く */
  parentId?: string | null;
  assignees: readonly (string | null)[];
  /** なければ空 */
  tags?: readonly (string | null)[];
  /** なければ空 */
  milestones?: readonly (string | null)[];
  start: string | null | undefined;
  due: string | null | undefined;
  closedAt?: string | null | undefined;
  url: string;
  updatedAt: string;
}

/** 1件の長さの上限(docs/データ構造.md)。タグ、マイルストーン、担当者で同じ */
const MAX_VALUE_LENGTH = 100;

/** 空の値を捨て、100文字を超える分を捨て、重なりを1つにして、max 件までにする。元の並びは保つ */
function cleanValues(values: readonly (string | null)[], max: number): string[] {
  const result: string[] = [];
  for (const value of values) {
    if (value === null || value === "") continue;
    const clipped = Array.from(value).slice(0, MAX_VALUE_LENGTH).join("");
    if (result.includes(clipped)) continue;
    result.push(clipped);
    if (result.length === max) break;
  }
  return result;
}

/** 担当者は20人まで */
export function cleanAssignees(values: readonly (string | null)[]): string[] {
  return cleanValues(values, 20);
}

/** タグは50件まで */
export function cleanTags(values: readonly (string | null)[]): string[] {
  return cleanValues(values, 50);
}

/** マイルストーンは20件まで */
export function cleanMilestones(values: readonly (string | null)[]): string[] {
  return cleanValues(values, 20);
}

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

/** 元の値の日付の部分をそのまま使う。時差で日付がずれないよう、時刻は変換しない。読めなければ null */
export function toDate(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const match = DATE_PREFIX.exec(value);
  if (match === null) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const valid =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day);
  return valid ? `${year ?? ""}-${month ?? ""}-${day ?? ""}` : null;
}

/** `url` が `https://` で始まらない課題は Task にしない(docs/品質.md) */
export function normalizeTask(raw: RawTask): Task | null {
  if (!raw.url.startsWith("https://")) return null;
  return {
    id: raw.id,
    kind: raw.kind,
    service: raw.service,
    title: raw.title,
    status: raw.status,
    closed: raw.closed,
    // 親を持つのは課題だけ。PR と MR は、渡されても捨てる
    parentId: raw.kind === "issue" ? (raw.parentId ?? null) : null,
    assignees: cleanAssignees(raw.assignees),
    // タグとマイルストーンは、PR と MR も持つ(開始日と期限と違い、空にしない)
    tags: cleanTags(raw.tags ?? []),
    milestones: cleanMilestones(raw.milestones ?? []),
    // プルリクエストとマージリクエストの開始日と期限は、いつも空(FR-007)
    start: raw.kind === "issue" ? toDate(raw.start) : null,
    due: raw.kind === "issue" ? toDate(raw.due) : null,
    // 完了日は、完了した課題だけが持つ。再び開かれた課題は、新しい応答で closed が false になるので null(FR-006)
    closedAt: raw.kind === "issue" && raw.closed ? toDate(raw.closedAt) : null,
    url: raw.url,
    updatedAt: raw.updatedAt,
    // 参照は、アダプターが題名と本文から作って持たせる(extractRefs)。コメントと状態は取得では読まない
    refs: [],
    commentRefs: [],
    review: null,
  };
}

/** 元のサービスの、プルリクエストかマージリクエストの状態 */
export interface PullState {
  /** `open`、`OPEN`、`opened`、`closed`、`CLOSED`、`locked`、`merged`、`MERGED` など */
  state: string;
  /** GitHub の `merged_at` がある */
  merged: boolean;
  draft: boolean;
}

/** FR-005 の表。GitHub と GitLab で同じ規則。既知でない値は固定の「不明」にして、完了にしない */
export function normalizePullStatus(input: PullState): { status: string; closed: boolean } {
  const state = input.state.toLowerCase();
  if (input.merged || state === "merged") return { status: "merged", closed: true };
  if (state === "closed") return { status: "closed", closed: true };
  if (state === "locked") return { status: "locked", closed: false };
  if (state === "open" || state === "opened") {
    if (input.draft) return { status: "draft", closed: false };
    return { status: state, closed: false };
  }
  return { status: "不明", closed: false };
}
