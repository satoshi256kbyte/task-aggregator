// ガントの行(課題と、その下の枝)を決める。絞り込みと一緒に行い、通信はしない(docs/画面構成.md)。
import type { Link, LinkStrength } from "./links";
import type { TaskView } from "./messages";
import { buildTaskTree } from "./list-tree";
import { applyFilter } from "./view-state";
import type { ViewFilter } from "./view-state";

export type GanttEntry =
  | { kind: "issue"; task: TaskView; depth: number }
  | { kind: "branch"; task: TaskView; issueId: string; strength: LinkStrength; depth: number };

export interface GanttEntries {
  entries: GanttEntry[];
  /** 枝にならない、見えているサービスの PR と MR の数(「ほかの PR と MR は一覧に出ています」) */
  unlinked: number;
}

/**
 * `tasks` は並べ替え済みの全部、`filter` は見せている範囲。一覧と同じ課題の木の順で、課題の行と、
 * その課題につながった完了していない PR と MR の枝を並べる(親課題、子課題、枝の最大3階層)。
 * `hideChildren` が真のときは、子課題とその枝を出さない。隠した枝は「ほかの PR と MR」の数に入れない。
 */
export function ganttEntries(
  tasks: readonly TaskView[],
  links: readonly Link[],
  filter: ViewFilter,
  hideChildren = false,
): GanttEntries {
  const visible = applyFilter(tasks, filter);
  const tree = buildTaskTree(visible, links, hideChildren);
  const shown = new Set<string>();
  const entries: GanttEntry[] = [];
  for (const entry of tree.entries) {
    if (entry.task.kind === "issue") {
      entries.push({ kind: "issue", task: entry.task, depth: entry.depth });
    } else if (entry.parentTaskId !== undefined && !entry.task.closed) {
      shown.add(entry.task.id);
      entries.push({
        kind: "branch",
        task: entry.task,
        issueId: entry.parentTaskId,
        strength: entry.strength ?? "body",
        depth: entry.depth,
      });
    }
  }
  const requests = visible.filter((t) => t.kind !== "issue").map((t) => t.id);
  const unlinked = requests.filter((id) => !shown.has(id) && !tree.hiddenByChildren.has(id)).length;
  return { entries, unlinked };
}
