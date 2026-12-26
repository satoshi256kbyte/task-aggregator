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
