// ガントの行(課題と、その下の枝)を決める。絞り込みと一緒に行い、通信はしない(docs/画面構成.md)。
import type { Link, LinkStrength } from "./links";
import type { TaskView } from "./messages";
import { applyFilter } from "./view-state";
import type { ViewFilter } from "./view-state";

export interface ListRelationship {
  taskId: string;
  relatedTask: TaskView;
  strength: LinkStrength;
  direction: "issue-to-branch" | "branch-to-issue";
}

/**
 * 一覧の見えているタスク同士の関係を、課題側とPR/MR側の双方から引ける形にする。
 * 相手が一覧にいない関係は表示対象から外し、入力順に左右されないようID順にそろえる。
 */
export function listRelationships(
  tasks: readonly TaskView[],
  links: readonly Link[],
): ReadonlyMap<string, readonly ListRelationship[]> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const result = new Map<string, ListRelationship[]>();
  for (const task of [...tasks].sort((a, b) => compareId(a, b))) result.set(task.id, []);
  for (const link of links) {
    const issue = byId.get(link.issueId);
    const branch = byId.get(link.branchId);
    if (
      issue === undefined ||
      branch === undefined ||
      issue.kind !== "issue" ||
      branch.kind === "issue"
    ) {
      continue;
    }
    result.get(issue.id)?.push({
      taskId: issue.id,
      relatedTask: branch,
      strength: link.strength,
      direction: "issue-to-branch",
    });
    result.get(branch.id)?.push({
      taskId: branch.id,
      relatedTask: issue,
      strength: link.strength,
      direction: "branch-to-issue",
    });
  }
  for (const entries of result.values()) {
    entries.sort(
      (a, b) =>
        compareId(a.relatedTask, b.relatedTask) ||
        (a.strength === b.strength ? 0 : a.strength === "body" ? -1 : 1),
    );
  }
  return result;
}

export type GanttEntry =
  | { kind: "issue"; task: TaskView }
  | { kind: "branch"; task: TaskView; issueId: string; strength: LinkStrength };

export interface GanttEntries {
  entries: GanttEntry[];
  /** 枝にならない、見えているサービスの PR と MR の数(「ほかの PR と MR は一覧に出ています」) */
  unlinked: number;
}

function compareId(a: TaskView, b: TaskView): number {
  if (a.id < b.id) return -1;
  return a.id > b.id ? 1 : 0;
}

/**
 * `tasks` は並べ替え済みの全部、`filter` は見せている範囲。課題の順のまま、課題のすぐ下に、
 * つながった完了していない PR と MR を `id` の昇順で並べる。
 */
export function ganttEntries(
  tasks: readonly TaskView[],
  links: readonly Link[],
  filter: ViewFilter,
): GanttEntries {
  const visible = applyFilter(tasks, filter);
  const branchesOf = new Map<string, { strength: LinkStrength; id: string }[]>();
  for (const link of links) {
    branchesOf.set(link.issueId, [
      ...(branchesOf.get(link.issueId) ?? []),
      { strength: link.strength, id: link.branchId },
    ]);
  }
  const requests = new Map(visible.filter((t) => t.kind !== "issue").map((t) => [t.id, t]));
  const shown = new Set<string>();
  const entries: GanttEntry[] = [];
  for (const issue of visible) {
    if (issue.kind !== "issue") continue;
    entries.push({ kind: "issue", task: issue });
    const found: { task: TaskView; strength: LinkStrength }[] = [];
    for (const branch of branchesOf.get(issue.id) ?? []) {
      const task = requests.get(branch.id);
      if (task !== undefined && !task.closed) found.push({ task, strength: branch.strength });
    }
    found.sort((a, b) => compareId(a.task, b.task));
    for (const { task, strength } of found) {
      shown.add(task.id);
      entries.push({ kind: "branch", task, issueId: issue.id, strength });
    }
  }
  return { entries, unlinked: requests.size - shown.size };
}
