import { computeBurndown } from "./burndown";
import type { BurndownInput, BurndownResult } from "./burndown";
import { toDate } from "./normalize";
import type { TaskKind } from "./types";

export interface ProgressInput extends BurndownInput {
  assigneeNames: readonly string[];
  milestones: readonly string[];
}

export type ProgressGroupKind = "overall" | "milestone" | "assignee";

export interface ProgressMetrics {
  total: number;
  /** 理想値。期間が決まらないときは null */
  ideal: number | null;
  /** 今日までが期限の課題を完了したとみなした残り */
  planned: number;
  /** 今日までに完了した課題を除いた残り */
  actual: number;
  chart: BurndownResult;
}

export interface ProgressGroup {
  kind: ProgressGroupKind;
  name: string;
  tasks: ProgressInput[];
  metrics: ProgressMetrics;
}

const DAY_MS = 86_400_000;

function dayNumber(value: string | null): number | null {
  const date = toDate(value);
  if (date === null) return null;
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function completedDay(task: ProgressInput): number | null {
  if (!task.closed) return null;
  return dayNumber(task.closedAt) ?? dayNumber(task.updatedAt);
}

function closedByToday(task: ProgressInput, today: number | null): boolean {
  const day = completedDay(task);
  return day !== null && today !== null && day <= today;
}

function plannedByToday(task: ProgressInput, today: number | null): boolean {
  const due = dayNumber(task.due);
  return due !== null && today !== null && due <= today;
}

function issueTasks(tasks: readonly ProgressInput[]): ProgressInput[] {
  return tasks.filter((task) => task.kind === ("issue" satisfies TaskKind));
}

function idealAtToday(result: BurndownResult, today: string): number | null {
  if (result.kind !== "chart") return null;
  const todayDay = dayNumber(today);
  const first = result.points[0];
  const last = result.points.at(-1);
  if (todayDay === null || first === undefined || last === undefined) return null;
  const firstDay = dayNumber(first.date);
  const lastDay = dayNumber(last.date);
  if (firstDay === null || lastDay === null || todayDay <= firstDay) return first.ideal;
  if (todayDay >= lastDay) return last.ideal;
  const point = result.points.find((item) => item.date === today);
  return point?.ideal ?? null;
}

export function computeProgressMetrics(
  tasks: readonly ProgressInput[],
  today: string,
): ProgressMetrics {
  const issues = issueTasks(tasks);
  const todayDay = dayNumber(today);
  const chart = computeBurndown(issues, today);
  const total = issues.length;
  const planned = issues.filter((task) => !plannedByToday(task, todayDay)).length;
  const actual = issues.filter((task) => !closedByToday(task, todayDay)).length;
  return {
    total,
    ideal: idealAtToday(chart, today),
    planned,
    actual,
    chart,
  };
}

export function computeProgressGroups(
  tasks: readonly ProgressInput[],
  today: string,
): ProgressGroup[] {
  const issues = issueTasks(tasks);
  const groups: ProgressGroup[] = [
    {
      kind: "overall",
      name: "全体",
      tasks: issues,
      metrics: computeProgressMetrics(issues, today),
    },
  ];
  for (const kind of ["milestone", "assignee"] as const) {
    const names = new Set<string>();
    for (const task of issues) {
      for (const name of kind === "milestone" ? task.milestones : task.assigneeNames)
        names.add(name);
    }
    for (const name of [...names].sort((left, right) => left.localeCompare(right))) {
      const grouped = issues.filter((task) =>
        (kind === "milestone" ? task.milestones : task.assigneeNames).includes(name),
      );
      groups.push({
        kind,
        name,
        tasks: grouped,
        metrics: computeProgressMetrics(grouped, today),
      });
    }
  }
  return groups;
}
