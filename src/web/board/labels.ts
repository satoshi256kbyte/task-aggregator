// 画面に出す、サービスと種類の名前。
import type { Service, TaskKind } from "../../core/types";

export const SERVICE_NAMES: Record<Service, string> = {
  backlog: "Backlog",
  github: "GitHub",
  gitlab: "GitLab",
};

export const KIND_NAMES: Record<TaskKind, string> = {
  issue: "課題",
  pull_request: "プルリクエスト",
  merge_request: "マージリクエスト",
};

/** PR と MR の状態で、そのまま出してよい語。これ以外は「不明」で出す */
const KNOWN_PULL_STATUSES: ReadonlySet<string> = new Set([
  "opened",
  "closed",
  "locked",
  "open",
  "draft",
]);

/** 課題は元のサービスの言葉のまま。PR と MR は、`merged` を「マージ済み」、知らない値を「不明」にする */
export function statusLabel(task: { kind: TaskKind; status: string }): string {
  if (task.kind === "issue") return task.status;
  if (task.status === "merged") return "マージ済み";
  return KNOWN_PULL_STATUSES.has(task.status) ? task.status : "不明";
}
