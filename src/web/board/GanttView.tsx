// ガントチャート(docs/画面構成.md「課題の画面」の「ガント」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import type { DateRange } from "../../core/date-range";
import { ganttEntries } from "../../core/branches";
import type { GanttEntry } from "../../core/branches";
import { makeGanttCalendar } from "../../core/gantt-calendar";
import type { GanttCalendar, GanttCalendarDay } from "../../core/gantt-calendar";
import { ganttLayoutIn } from "../../core/gantt";
import type { GanttRow } from "../../core/gantt";
import type { ProgressInput } from "../../core/progress-gauge";
import { computeProgressGroups } from "../../core/progress-gauge";
import { lightning } from "../../core/lightning";
import type { LightningPoint } from "../../core/lightning";
import type { Link } from "../../core/links";
import type { BoardTask } from "../../core/messages";
import type { ViewFilter } from "../../core/view-state";
import { BranchTags } from "./PullTags";
import { ProgressGauge, ProgressGaugeLegend } from "./ProgressGauge";
import { AssigneeNames, MilestoneNames, choosingMilestones } from "./AssigneeNames";
import type { NameMatchingControl } from "./AssigneeNames";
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
  /** イナズマ線と「遅れ n 日」を出すか */
  showLine: boolean;
  /** イナズマ線のスイッチが切り替えられた */
  onShowLineChange: (showLine: boolean) => void;
  /** 名寄せ中だけ渡す。担当者の名前が選択のボタンになる */
  nameMatching?: NameMatchingControl;
  /** 子課題とその枝を隠す。進捗横棒の件数は変えない */
  hideChildren?: boolean;
}

// tasks は絞り込み済みなので、ganttEntries にはどれも外さない絞り込みを渡す
const ALL: ViewFilter = { services: ["backlog", "github", "gitlab"], sourceKey: null };

const MAX_LATE_DAYS = 9999;

/** 属性や文字に使うので、0〜100 に収め、小数の端数(0.55 * 100 など)を丸める */
function percent(value: number): number {
  const inside = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return Math.round(inside * 1000) / 1000;
}

function lateText(days: number): string {
  return days > MAX_LATE_DAYS ? `遅れ ${String(MAX_LATE_DAYS)} 日以上` : `遅れ ${String(days)} 日`;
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

function Title({
  task,
  child,
  matching,
}: {
  task: BoardTask;
  child: boolean;
  matching?: NameMatchingControl | undefined;
}) {
  return (
    <span class="gantt-title">
      {child && (
        <>
          <span class="task-child-mark" aria-hidden="true">
            └
          </span>
          <span class="visually-hidden">子課題: </span>
        </>
      )}
      <TaskIcons task={task} />
      <Name task={task} />
      {choosingMilestones(task, matching) && (
        <span class="gantt-assignees">
          <MilestoneNames task={task} matching={matching} />
        </span>
      )}
      {task.assigneeNames.length > 0 && (
        <span class="gantt-assignees" title={task.assigneeTip ?? undefined}>
          <AssigneeNames task={task} matching={matching} />
        </span>
      )}
    </span>
  );
}

function Track({
  task,
  place,
  point,
  calendar,
}: {
  task: BoardTask;
  place: GanttRow | undefined;
  point: LightningPoint | undefined;
  calendar: GanttCalendar | null;
}) {
  const shown = place !== undefined && place.kind !== "none" ? place : null;
  const late = point?.kind === "late";
  const lateTextValue = late ? lateText(point.lateDays) : undefined;
  const barTitle = `${task.start ?? ""} 〜 ${task.due ?? ""}${lateTextValue === undefined ? "" : `、${lateTextValue}`}`;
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
          title={barTitle}
          {...(lateTextValue === undefined ? {} : { role: "img", "aria-label": lateTextValue })}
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
    <div class={`gantt-branch gantt-depth-${String(entry.depth)}`}>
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

export function GanttView({
  tasks,
  progressTasks = tasks,
  links,
  range,
  today,
  showLine,
  onShowLineChange,
  nameMatching,
  hideChildren = false,
}: GanttViewProps) {
  // PR と MR は期限がないので棒は出さず、つながった課題の下に枝の行で出す
  const { entries, unlinked } = ganttEntries(tasks, links, ALL, hideChildren);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const issues = entries.flatMap((e) => (e.kind === "issue" ? [e.task] : []));
  const layout = ganttLayoutIn(issues, range);
  const calendar =
    layout.from === null || layout.to === null
      ? null
      : makeGanttCalendar({ start: layout.from, end: layout.to }, today);
  const line = lightning(today, issues, layout);
  const overall = computeProgressGroups(progressTasks, today)[0];

  // イナズマ線の縦の位置は、枝の行も数えた行の番号で測る
  const coords: { x: number; row: number }[] = [];
  let index = 0;
  const rows = entries.map((entry, rowNumber) => {
    const task = byId.get(entry.task.id) ?? entry.task;
    if (entry.kind === "branch") {
      return <Branch key={`${entry.issueId}\u0000${task.id}`} entry={entry} task={task} />;
    }
    const place = layout.rows[index];
    const point = line.points[index];
    index += 1;
    if (point !== undefined && point.kind !== "none")
      coords.push({ x: point.percent, row: rowNumber });
    return (
      <div
        key={task.id}
        class={`gantt-row${task.closed ? " closed" : ""}${entry.depth > 1 ? ` gantt-depth-${String(entry.depth)}` : ""}`}
      >
        <Title task={task} child={entry.depth > 1} matching={nameMatching} />
        <span class="gantt-source">{task.sourceLabel}</span>
        <Track task={task} place={place} point={point} calendar={calendar} />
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
      {/* 見せ方の切り替えではなく、線を出すか出さないかのオンとオフなので、ガントの上のスイッチにする(docs/画面構成.md) */}
      <label class="lightning-switch">
        <input
          type="checkbox"
          role="switch"
          checked={showLine}
          onChange={(event) => {
            onShowLineChange(event.currentTarget.checked);
          }}
        />
        イナズマ線
      </label>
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
          {layout.from !== null && (
            <div class="gantt-today" style={{ left: `${String(percent(line.todayPercent))}%` }} />
          )}
          {layout.from !== null && showLine && coords.length > 0 && (
            // 横は 0〜100、縦は行の番号(行の高さは同じ)。ガントに出ている課題の行だけを結ぶ
            <svg
              class="lightning-line"
              viewBox={`0 0 100 ${String(entries.length)}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                points={coords
                  .map((c) => `${String(percent(c.x))},${String(c.row + 0.5)}`)
                  .join(" ")}
                fill="none"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          )}
        </div>
      </div>
    </section>
  );
}
