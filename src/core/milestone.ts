// マイルストーンの名寄せ(docs/機能-マイルストーンの名寄せ.md)。VS Code にも DB にも依存しない。
// 自動ではまとめない。設定 `milestoneGroups` に書いた名前だけを、完全に同じ文字列で照らす。
import type { AssigneeChoice } from "./assignee";

/** 設定 `milestoneGroups` の1行(検査済み) */
export interface MilestoneGroup {
  name: string;
  milestones: readonly string[];
}

/** 元の名前 → 組。上の組が先に入れ、あとの組の同じ名前は使わない */
export type MilestoneIndex = ReadonlyMap<string, MilestoneGroup>;

export function buildMilestoneIndex(groups: readonly MilestoneGroup[]): MilestoneIndex {
  const index = new Map<string, MilestoneGroup>();
  for (const group of groups) {
    for (const milestone of group.milestones) {
      if (!index.has(milestone)) index.set(milestone, group);
    }
  }
  return index;
}

export interface ResolvedMilestones {
  /** 組の題に置き換えた名前。元の並びの順で、同じ名前は1つ */
  names: string[];
  /** 名寄せのために選べるマイルストーン。`names` と同じ順。組のときは、組に入れた全部の名前を持つ */
  choices: AssigneeChoice[];
}

/** 課題のマイルストーンを、組の題に置き換える。組に入っていない名前は、元の名前のまま */
export function resolveMilestones(
  index: MilestoneIndex,
  milestones: readonly string[],
): ResolvedMilestones {
  const names: string[] = [];
  const choices: AssigneeChoice[] = [];
  for (const milestone of milestones) {
    const group = index.get(milestone);
    const name = group === undefined ? milestone : group.name;
    if (names.includes(name)) continue;
    names.push(name);
    if (milestone === "") continue;
    choices.push({
      displayName: name,
      spellings:
        group === undefined ? [milestone] : [...new Set(group.milestones)].filter((s) => s !== ""),
    });
  }
  return { names, choices };
}
