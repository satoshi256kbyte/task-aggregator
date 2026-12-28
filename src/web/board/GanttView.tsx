// ガントチャート(docs/画面構成.md「課題の画面」の「ガント」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import type { DateRange } from "../../core/date-range";
import { ganttEntries } from "../../core/branches";
import type { GanttEntry } from "../../core/branches";
import { makeGanttCalendar } from "../../core/gantt-calendar";
import type { GanttCalendar, GanttCalendarDay } from "../../core/gantt-calendar";
import { ganttLayoutIn, dayNumber } from "../../core/gantt";
import type { GanttRow } from "../../core/gantt";
import type { ProgressInput } from "../../core/progress-gauge";
import { computeProgressGroups } from "../../core/progress-gauge";
import type { Link } from "../../core/links";
import type { BoardTask } from "../../core/messages";
import type { ViewFilter } from "../../core/view-state";
import { BranchTags } from "./PullTags";
import { ProgressGauge, ProgressGaugeLegend } from "./ProgressGauge";
import { TaskIcons } from "./TaskIcons";

export interface GanttViewProps {
  /** 見せている課題、PR と MR。サービスの印と日付の範囲で絞り、並べ替えたもの */
  tasks: readonly BoardTask[];
  links: readonly Link[];
  range: DateRange;
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today: string;
  /** 日付範囲で絞る前の課題。全体の進捗横棒に使う */
  progressTasks?: readonly ProgressInput[];
}

// tasks は絞り込み済みなので、ganttEntries にはどれも外さない絞り込みを渡す
const ALL: ViewFilter = { services: ["backlog", "github", "gitlab"], sourceKey: null };

/** 属性や文字に使うので、0〜100 に収め、小数の端数(0.55 * 100 など)を丸める */
function percent(value: number): number {
  const inside = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return Math.round(inside * 1000) / 1000;
}

function calendarDayClass(day: GanttCalendarDay): string {
  return [
    "gantt-calendar-day",
    day.isWeekend ? "gantt-calendar-weekend" : "",
    day.isHoliday ? "gantt-calendar-holiday" : "",
    day.isToday ? "gantt-calendar-today" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function CalendarHeader({ calendar }: { calendar: GanttCalendar }) {
  return (
    <div class="gantt-calendar-header" aria-label="ガントの日付見出し">
      <span aria-hidden="true" />
      <span aria-hidden="true" />
      <span class="gantt-calendar-track">
        <span
          class="gantt-calendar-months"
          style={{ gridTemplateColumns: `repeat(${String(calendar.days.length)}, minmax(0, 1fr))` }}
        >
          {calendar.months.map((month) => (
            <span
              key={`${String(month.year)}-${String(month.month)}`}
              class="gantt-calendar-month"
              style={{
                gridColumn: `${String(month.startIndex + 1)} / span ${String(month.dayCount)}`,
              }}
            >
              {month.label}
            </span>
          ))}
        </span>
        <span
          class="gantt-calendar-days"
          style={{ gridTemplateColumns: `repeat(${String(calendar.days.length)}, minmax(0, 1fr))` }}
        >
          {calendar.days.map((day) => (
            <span
              key={day.date}
              class={calendarDayClass(day)}
              role="columnheader"
              title={day.accessibleLabel}
              aria-label={day.accessibleLabel}
            >
              {String(day.day)}
              {day.isToday && (
                <span class="gantt-calendar-today-mark" aria-hidden="true">
                  ●
                </span>
              )}
            </span>
          ))}
        </span>
      </span>
    </div>
  );
}

function Name({ task }: { task: BoardTask }) {
  // URL は、サーバーが検査した openUrl だけを使う。画面で URL を作らない(docs/セキュリティ.md)
  return (
    <span class="gantt-name" title={task.title}>
      {task.openUrl === undefined ? (
        task.title
      ) : (
        <a href={task.openUrl} target="_blank" rel="noopener noreferrer">
          {task.title}
        </a>
      )}
    </span>
  );
}

function Title({ task }: { task: BoardTask }) {
  return (
    <span class="gantt-title">
      <TaskIcons task={task} />
      <Name task={task} />
    </span>
  );
}

function Track({
  task,
  place,
  calendar,
}: {
  task: BoardTask;
  place: GanttRow | undefined;
  calendar: GanttCalendar | null;
}) {
  const shown = place !== undefined && place.kind !== "none" ? place : null;
  return (
    <span class="gantt-track">
      {calendar?.days.map((day, index) => (
        <span
          key={day.date}
          class={calendarDayClass(day)}
          style={{
            left: `${String((index * 100) / calendar.days.length)}%`,
            width: `${String(100 / calendar.days.length)}%`,
          }}
          aria-hidden="true"
        />
      ))}
      {shown !== null && (
        <span
          class={`${shown.kind === "bar" ? "gantt-bar" : "gantt-due-only"} ${task.service}`}
          style={{
            left: `${String(percent(shown.left))}%`,
            width: `${String(percent(shown.width))}%`,
          }}
          title={`${task.start ?? ""} 〜 ${task.due ?? ""}`}
        />
      )}
    </span>
  );
}

function Branch({
  entry,
  task,
}: {
  entry: Extract<GanttEntry, { kind: "branch" }>;
  task: BoardTask;
}) {
  return (
    <div class="gantt-branch">
      <span class="gantt-title">
        <TaskIcons task={task} />
        <Name task={task} />
        {entry.strength === "comment" && <span class="branch-comment-note">コメントで言及</span>}
        <BranchTags task={task} />
      </span>
      <span class="gantt-source">{task.sourceLabel}</span>
      <span />
    </div>
  );
}

export function GanttView({ tasks, progressTasks = tasks, links, range, today }: GanttViewProps) {
  // PR と MR は期限がないので棒は出さず、つながった課題の下に枝の行で出す
  const { entries, unlinked } = ganttEntries(tasks, links, ALL);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const issues = entries.flatMap((e) => (e.kind === "issue" ? [e.task] : []));
  const layout = ganttLayoutIn(issues, range);
  const calendar =
    layout.from === null || layout.to === null
      ? null
      : makeGanttCalendar({ start: layout.from, end: layout.to }, today);
  const overall = computeProgressGroups(progressTasks, today)[0];
  const todayPercent =
    layout.from === null || layout.to === null
      ? null
      : (() => {
          const start = dayNumber(layout.from);
          const end = dayNumber(layout.to);
          const current = dayNumber(today);
          const total = end - start + 1;
          return percent(((Math.min(end, Math.max(start, current)) - start + 0.5) / total) * 100);
        })();

  let index = 0;
  const rows = entries.map((entry) => {
    const task = byId.get(entry.task.id) ?? entry.task;
    if (entry.kind === "branch") {
      return <Branch key={`${entry.issueId}\u0000${task.id}`} entry={entry} task={task} />;
    }
    const place = layout.rows[index];
    index += 1;
    return (
      <div key={task.id} class={task.closed ? "gantt-row closed" : "gantt-row"}>
        <Title task={task} />
        <span class="gantt-source">{task.sourceLabel}</span>
        <Track task={task} place={place} calendar={calendar} />
      </div>
    );
  });

  return (
    <section class="gantt" aria-label="ガントチャート">
      {overall !== undefined && overall.metrics.total > 0 && (
        <>
          <ProgressGaugeLegend />
          <ProgressGauge group={overall} dialogId="progress-dialog-overall-gantt" />
        </>
      )}
      {unlinked > 0 && (
        <p class="branch-unlinked-note">{`ほかの PR と MR は一覧に出ています(${String(unlinked)}件)`}</p>
      )}
      {layout.from !== null && layout.to !== null && (
        <div class="gantt-range">{`${layout.from} 〜 ${layout.to}`}</div>
      )}
      {calendar !== null && <CalendarHeader calendar={calendar} />}
      <div class="gantt-body">
        {rows}
        <div class="gantt-overlay">
          {todayPercent !== null && (
            <div class="gantt-today" style={{ left: `${String(todayPercent)}%` }} />
          )}
        </div>
      </div>
    </section>
  );
}
