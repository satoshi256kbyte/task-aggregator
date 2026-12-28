import type { TaskKind } from "./types";

/** 課題を除き、プルリクエストとマージリクエストだけを選ぶ。 */
export function pullRequestsOnly<T extends { kind: TaskKind }>(tasks: readonly T[]): T[] {
  return tasks.filter((task) => task.kind === "pull_request" || task.kind === "merge_request");
}
