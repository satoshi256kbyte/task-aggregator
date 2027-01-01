import type { ApiProject } from "../../src/core/messages";

/** 保存して読み戻した設定の案件は、1から順に `id` を持つ(空の DB に保存したとき) */
export function withIds<T extends { projects: ApiProject[] }>(document: T): T {
  return { ...document, projects: document.projects.map((p, i) => ({ id: i + 1, ...p })) };
}

/** 読み戻した設定から、案件の `id` を外す */
export function withoutIds<T extends { projects: ApiProject[] }>(document: T): T {
  return {
    ...document,
    projects: document.projects.map(
      (p) =>
        Object.fromEntries(Object.entries(p).filter(([k]) => k !== "id")) as unknown as ApiProject,
    ),
  };
}
