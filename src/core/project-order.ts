import type { ApiProject } from "./messages";

/** ナビゲーションに見えている案件の隣と、設定内の位置を入れ替える。 */
export function moveProject(
  projects: readonly ApiProject[],
  visibleNames: readonly string[],
  projectName: string,
  delta: -1 | 1,
): ApiProject[] {
  const visibleIndex = visibleNames.indexOf(projectName);
  const neighbor = visibleNames[visibleIndex + delta];
  if (visibleIndex < 0 || neighbor === undefined) return [...projects];
  const from = projects.findIndex((project) => project.name === projectName);
  const to = projects.findIndex((project) => project.name === neighbor);
  if (from < 0 || to < 0) return [...projects];
  const result = [...projects];
  const current = result[from];
  result[from] = result[to] as ApiProject;
  result[to] = current as ApiProject;
  return result;
}
