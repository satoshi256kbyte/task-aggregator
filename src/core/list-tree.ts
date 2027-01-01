// 一覧とガントが同じ順で使う課題の木(親課題、子課題、PR/MR)を作る。表示中の控えだけを使い、通信はしない。
import type { Link, LinkStrength } from "./links";
import type { TaskView } from "./messages";

export interface ListEntry<T extends TaskView = TaskView> {
  task: T;
  /** 1 は最上位、2 は親課題の子課題か課題につながったPR/MR、3 は子課題につながったPR/MR */
  depth: number;
  strength?: LinkStrength;
  /** 子課題の親課題と、PR/MR のつながった課題の id。最上位は持たない */
  parentTaskId?: string;
}

export interface TaskTree<T extends TaskView = TaskView> {
  entries: ListEntry<T>[];
  /**
   * 子課題を隠したために出さなかった PR/MR の id。隠した子課題だけにつながり、
   * 最上位へ出す代わりに隠したもの
   */
  hiddenByChildren: ReadonlySet<string>;
}

function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 親が使える課題だけを残した、子の id から親の id への対応。
 * 親が表示中の課題にいない、サービスが違う、自分自身の課題は親にしない。
 * 循環は、循環の中でIDの辞書順で後ろの課題の親を外して切る。入力の順番に左右されない。
 */
function parentLinks(issues: ReadonlyMap<string, TaskView>): Map<string, string> {
  const parents = new Map<string, string>();
  for (const issue of issues.values()) {
    const parent = issue.parentId === null ? undefined : issues.get(issue.parentId);
    if (parent !== undefined && parent.id !== issue.id && parent.service === issue.service) {
      parents.set(issue.id, parent.id);
    }
  }
  // 親を1つしか持たないので、どの課題から辿っても、行き着く先は最上位か1つの循環
  const done = new Set<string>();
  for (const start of [...parents.keys()].sort(compareId)) {
    const path: string[] = [];
    const onPath = new Set<string>();
    let current: string | undefined = start;
    while (current !== undefined && !done.has(current)) {
      if (onPath.has(current)) {
        const cycle = path.slice(path.indexOf(current));
        parents.delete(cycle.reduce((a, b) => (compareId(a, b) >= 0 ? a : b)));
        break;
      }
      onPath.add(current);
      path.push(current);
      current = parents.get(current);
    }
    for (const id of path) done.add(id);
  }
  return parents;
}

/**
 * 課題の木を作る。`tasks` の順を、最上位の課題と、同じ親の子課題の順に使う。
 * 親課題の行のすぐ下に、親につながったPR/MR(ID順)、子課題(それぞれの下に、つながったPR/MR)の順に並べる。
 * 子課題になれるのは、親が最上位の課題のときだけ。孫にあたる課題は、親を使わず最上位に置く。
 * PR/MRは、表示中の課題につながっていればその課題の下に、つながっていなければ最上位に出す。
 * `hideChildren` が真のときは、子課題とその下のPR/MRを出さない。
 */
export function buildTaskTree<T extends TaskView>(
  tasks: readonly T[],
  links: readonly Link[],
  hideChildren = false,
): TaskTree<T> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const issues = new Map(tasks.filter((task) => task.kind === "issue").map((t) => [t.id, t]));
  const parents = parentLinks(issues);
  // 子課題は、親がさらに親を持たないときだけ。深さは親課題と子課題の2つまで
  const childOf = new Map<string, string>();
  for (const [id, parent] of parents) if (!parents.has(parent)) childOf.set(id, parent);
  const childrenOf = new Map<string, T[]>();
  for (const task of tasks) {
    const parent = childOf.get(task.id);
    const issue = issues.get(task.id);
    if (parent === undefined || issue === undefined) continue;
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), task]);
  }

  const branchesOf = new Map<string, { task: T; strength: LinkStrength }[]>();
  const linkedBranchIds = new Set<string>();
  for (const link of links) {
    const issue = issues.get(link.issueId);
    const branch = byId.get(link.branchId);
    if (issue === undefined || branch === undefined || branch.kind === "issue") continue;
    branchesOf.set(issue.id, [
      ...(branchesOf.get(issue.id) ?? []),
      { task: branch, strength: link.strength },
    ]);
    linkedBranchIds.add(branch.id);
  }
  for (const branches of branchesOf.values())
    branches.sort((a, b) => compareId(a.task.id, b.task.id));

  const entries: ListEntry<T>[] = [];
  const shownBranchIds = new Set<string>();
  const pushBranches = (issue: T, depth: number): void => {
    for (const branch of branchesOf.get(issue.id) ?? []) {
      shownBranchIds.add(branch.task.id);
      entries.push({
        task: branch.task,
        depth,
        strength: branch.strength,
        parentTaskId: issue.id,
      });
    }
  };
  for (const task of tasks) {
    if (task.kind !== "issue") {
      if (!linkedBranchIds.has(task.id)) entries.push({ task, depth: 1 });
      continue;
    }
    if (childOf.has(task.id)) continue;
    entries.push({ task, depth: 1 });
    pushBranches(task, 2);
    if (hideChildren) continue;
    for (const child of childrenOf.get(task.id) ?? []) {
      entries.push({ task: child, depth: 2, parentTaskId: task.id });
      pushBranches(child, 3);
    }
  }
  const hiddenByChildren = new Set([...linkedBranchIds].filter((id) => !shownBranchIds.has(id)));
  return { entries, hiddenByChildren };
}

/**
 * 課題を親、つながったPR/MRを子として一覧の行へ展開する。
 * flatが真のときは、PR/MRだけの一覧や札絞り込みのため、親子関係も使わず、すべてを同じ階層にする。
 */
export function listEntries<T extends TaskView>(
  tasks: readonly T[],
  links: readonly Link[],
  flat = false,
  hideChildren = false,
): ListEntry<T>[] {
  if (flat) return tasks.map((task) => ({ task, depth: 1 }));
  return buildTaskTree(tasks, links, hideChildren).entries;
}
