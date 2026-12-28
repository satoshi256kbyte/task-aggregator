// 一覧の行を課題とPR/MRの親子関係へ展開する。表示中の控えだけを使い、通信はしない。
import type { Link, LinkStrength } from "./links";
import type { TaskView } from "./messages";

export interface ListEntry<T extends TaskView = TaskView> {
  task: T;
  depth: number;
  strength?: LinkStrength;
}

/**
 * 課題を親、つながったPR/MRを子として一覧の行へ展開する。
 * flatが真のときは、PR/MRだけの一覧や札絞り込みのため、すべてを同じ階層にする。
 */
export function listEntries<T extends TaskView>(
  tasks: readonly T[],
  links: readonly Link[],
  flat = false,
): ListEntry<T>[] {
  if (flat) return tasks.map((task) => ({ task, depth: 1 }));

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const children = new Map<string, { task: T; strength: LinkStrength }[]>();
  const linkedBranchIds = new Set<string>();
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
    children.set(issue.id, [
      ...(children.get(issue.id) ?? []),
      { task: branch, strength: link.strength },
    ]);
    linkedBranchIds.add(branch.id);
  }
  for (const entries of children.values()) {
    entries.sort((a, b) => (a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0));
  }

  const entries: ListEntry<T>[] = [];
  for (const task of tasks) {
    if (task.kind !== "issue" && linkedBranchIds.has(task.id)) continue;
    entries.push({ task, depth: 1 });
    for (const child of children.get(task.id) ?? []) {
      entries.push({ task: child.task, depth: 2, strength: child.strength });
    }
  }
  return entries;
}
