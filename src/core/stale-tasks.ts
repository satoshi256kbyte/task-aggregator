// 古い課題の選び方(docs/データ構造.md「古い課題の削除」、docs/機能-古い課題の削除.md)。純粋な関数だけ。
import { toDate } from "./normalize";
import type { Task } from "./types";

export const DEFAULT_STALE_DAYS = 365;
export const MIN_STALE_DAYS = 1;
export const MAX_STALE_DAYS = 3650;

const DAY_MS = 86_400_000;

/** 日数は、1〜3650の整数 */
export function isStaleDays(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_STALE_DAYS &&
    value <= MAX_STALE_DAYS
  );
}

/** 今日(YYYY-MM-DD、UTC)から days 日前の日付。この日以前に完了したものが、古い課題 */
export function staleCutoff(today: string, days: number): string {
  const base = Date.parse(`${today}T00:00:00Z`);
  return new Date(base - days * DAY_MS).toISOString().slice(0, 10);
}

export type StaleCandidate = Pick<Task, "id" | "kind" | "closed" | "closedAt" | "updatedAt">;

/**
 * 完了日。課題は `closedAt`、取れない課題と PR/MR は `updatedAt` の日付の部分を使う
 * (バーンダウンチャートと同じ決まり)。どちらも読めなければ null
 */
function closedDate(task: StaleCandidate): string | null {
  if (task.kind === "issue") {
    const given = toDate(task.closedAt);
    if (given !== null) return given;
  }
  return toDate(task.updatedAt);
}

/**
 * 古い課題の `id`。完了済み(`closed`)で、完了日が「今日 − 日数」以前のものだけ。
 * 開いている課題は、日数にかかわらず入れない
 */
export function selectStaleTasks(
  tasks: readonly StaleCandidate[],
  today: string,
  days: number,
): string[] {
  const cutoff = staleCutoff(today, days);
  const ids: string[] = [];
  for (const task of tasks) {
    if (!task.closed) continue;
    const date = closedDate(task);
    if (date !== null && date <= cutoff) ids.push(task.id);
  }
  return ids;
}
