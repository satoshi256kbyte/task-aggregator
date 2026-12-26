// 日付の範囲で課題を絞る(docs/機能-課題の絞り込み.md、docs/画面構成.md「日付の範囲」)。
// 日付は時刻を持たない YYYY-MM-DD。時差でずれないよう、UTC の日として数える。

export interface DateRange {
  /** 始まりの日(YYYY-MM-DD、含む) */
  start: string;
  /** 終わりの日(YYYY-MM-DD、含む) */
  end: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BEFORE_TODAY = 14;
const AFTER_TODAY = 28;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD を、その日の UTC の 0 時のミリ秒にする。日付でなければ null */
function toDay(value: string): number | null {
  const match = DATE.exec(value);
  if (match === null) return null;
  const [, y, m, d] = match;
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d));
  const back = new Date(ms);
  return back.getUTCFullYear() === Number(y) &&
    back.getUTCMonth() === Number(m) - 1 &&
    back.getUTCDate() === Number(d)
    ? ms
    : null;
}

function fromDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(value: string, days: number): string {
  return fromDay((toDay(value) ?? 0) + days * DAY_MS);
}

/** ブラウザーの地域の日付。今日はこれで決める */
export function localDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** 遅れている課題が見えるよう、今日より少し前から始める */
export function defaultRange(today: string): DateRange {
  return { start: addDays(today, -BEFORE_TODAY), end: addDays(today, AFTER_TODAY) };
}

export function isValidRange(range: DateRange): boolean {
  const start = toDay(range.start);
  const end = toDay(range.end);
  return start !== null && end !== null && start <= end;
}

/** 範囲の日数のまま、前(-1)か後ろ(1)へずらす */
export function shiftRange(range: DateRange, direction: -1 | 1): DateRange {
  const days = ((toDay(range.end) ?? 0) - (toDay(range.start) ?? 0)) / DAY_MS + 1;
  return {
    start: addDays(range.start, direction * days),
    end: addDays(range.end, direction * days),
  };
}

export interface DatedTask {
  start: string | null;
  due: string | null;
  closed: boolean;
}

/**
 * 開始日から期限までが、範囲と1日でも重なるか。片方の日付だけなら、その1日として扱う。
 * 期限が範囲より前でも、完了していなければ当てはまる(遅れを見落とさないため)。日付のないものは、いつも当てはまる。
 */
export function inRange(task: DatedTask, range: DateRange): boolean {
  const { start, due } = task;
  if (start === null && due === null) return true;
  // 開始日が期限より後なら、ガントと同じく期限の1日にする(docs/データ構造.md)
  const from = start !== null && due !== null && start > due ? due : (start ?? due ?? "");
  const to = due ?? start ?? "";
  if (from <= range.end && to >= range.start) return true;
  return !task.closed && due !== null && due < range.start;
}
