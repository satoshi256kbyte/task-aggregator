// ガントの日付列と休みの日の分類を決める。現在時刻と通信を読まない純粋な関数(docs/画面構成.md)。
import holidayJp from "@holiday-jp/holiday_jp";
import type { DateRange } from "./date-range";
import { dayNumber, isRealDate } from "./gantt";

const DAY_MS = 86_400_000;
const WEEKDAY_LABELS = [
  "日曜日",
  "月曜日",
  "火曜日",
  "水曜日",
  "木曜日",
  "金曜日",
  "土曜日",
] as const;

export type HolidayMap = Readonly<Record<string, string>>;
export type GanttDayKind = "weekday" | "weekend" | "holiday" | "holiday-weekend";

export interface GanttCalendarDay {
  date: string;
  year: number;
  month: number;
  day: number;
  weekday: number;
  weekdayLabel: string;
  holidayName: string | null;
  isWeekend: boolean;
  isHoliday: boolean;
  isToday: boolean;
  kind: GanttDayKind;
  accessibleLabel: string;
}

export interface GanttCalendarMonth {
  year: number;
  month: number;
  label: string;
  startIndex: number;
  dayCount: number;
}

export interface GanttCalendar {
  from: string;
  to: string;
  days: GanttCalendarDay[];
  months: GanttCalendarMonth[];
}

const holidayRecords = holidayJp.holidays as Readonly<Record<string, { name: string }>>;

/** パッケージに同梱された祝日表。画面表示時に外部へ問い合わせない。 */
export const JAPANESE_HOLIDAYS: HolidayMap = Object.fromEntries(
  Object.entries(holidayRecords).map(([date, holiday]) => [date, holiday.name]),
);

function dayText(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

function dateParts(date: string): { year: number; month: number; day: number } {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  };
}

function dayKind(isWeekend: boolean, isHoliday: boolean): GanttDayKind {
  if (isHoliday) return isWeekend ? "holiday-weekend" : "holiday";
  return isWeekend ? "weekend" : "weekday";
}

function accessibleLabel(
  date: string,
  weekdayLabel: string,
  holidayName: string | null,
  isToday: boolean,
): string {
  const reasons = [weekdayLabel];
  if (holidayName !== null) reasons.push(`祝日 ${holidayName}`);
  if (isToday) reasons.push("今日");
  return `${date}、${reasons.join("、")}`;
}

function calendarDay(date: string, today: string, holidays: HolidayMap): GanttCalendarDay {
  const { year, month, day } = dateParts(date);
  const weekday = new Date(dayNumber(date) * DAY_MS).getUTCDay();
  const holidayName = holidays[date] ?? null;
  const isWeekend = weekday === 0 || weekday === 6;
  const isHoliday = holidayName !== null;
  const isToday = isRealDate(today) && date === today;
  const weekdayLabel = WEEKDAY_LABELS[weekday] ?? "不明";
  return {
    date,
    year,
    month,
    day,
    weekday,
    weekdayLabel,
    holidayName,
    isWeekend,
    isHoliday,
    isToday,
    kind: dayKind(isWeekend, isHoliday),
    accessibleLabel: accessibleLabel(date, weekdayLabel, holidayName, isToday),
  };
}

function monthsOf(days: readonly GanttCalendarDay[]): GanttCalendarMonth[] {
  const months: GanttCalendarMonth[] = [];
  for (const [index, day] of days.entries()) {
    const previous = months.at(-1);
    if (previous?.year === day.year && previous.month === day.month) {
      previous.dayCount += 1;
      continue;
    }
    months.push({
      year: day.year,
      month: day.month,
      label: `${String(day.year)}年${String(day.month)}月`,
      startIndex: index,
      dayCount: 1,
    });
  }
  return months;
}

/** 範囲内の全日を、年月のまとまりと曜日・祝日・今日の分類付きで返す。 */
export function makeGanttCalendar(
  range: DateRange,
  today: string,
  holidays: HolidayMap = JAPANESE_HOLIDAYS,
): GanttCalendar | null {
  if (!isRealDate(range.start) || !isRealDate(range.end)) return null;
  const first = dayNumber(range.start);
  const last = dayNumber(range.end);
  if (first > last) return null;
  const days = Array.from({ length: last - first + 1 }, (_, index) =>
    calendarDay(dayText(first + index), today, holidays),
  );
  return {
    from: range.start,
    to: range.end,
    days,
    months: monthsOf(days),
  };
}
