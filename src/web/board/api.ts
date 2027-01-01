// 課題の画面とサーバーのやり取り(docs/画面構成.md「HTTP API」)。同じサーバーの /api だけを呼ぶ。
import type {
  BoardState,
  NavResponse,
  RefreshStatus,
  SavedSearchSummary,
  StaleTasksConflict,
  StaleTasksDeleteResponse,
  StaleTasksResponse,
} from "../../core/messages";
import type { Keyword } from "../../core/search";

/** URL のクエリで持つ、見せている範囲(docs/画面構成.md「画面の経路」) */
export interface BoardQuery {
  project: string;
  service?: string;
  source?: string;
  pulls?: "only";
  savedSearch?: string;
}

export type StateOutcome =
  { kind: "ok"; state: BoardState } | { kind: "not-found" } | { kind: "failed" };

/** 始めた(202)か、更新中で断られた(409)か、届かなかったか */
export type StartOutcome =
  { kind: "started"; status: RefreshStatus } | { kind: "busy" } | { kind: "failed" };

export type SavedSearchSaveOutcome =
  { kind: "saved"; saved: SavedSearchSummary } | { kind: "invalid" } | { kind: "failed" };
export type SavedSearchDeleteOutcome =
  { kind: "deleted"; saved: SavedSearchSummary } | { kind: "not-found" } | { kind: "failed" };

/** 古い課題の件数。日数が範囲外(422)、または届かなかった */
export type StaleCountOutcome =
  { kind: "ok"; counts: StaleTasksResponse } | { kind: "invalid" } | { kind: "failed" };
/** 削除の結果。件数が変わった(409)ときは、新しい件数を持つ。更新中(409)は busy。何も消していない */
export type StaleDeleteOutcome =
  | { kind: "deleted"; result: StaleTasksDeleteResponse }
  | { kind: "changed"; current: StaleTasksResponse }
  | { kind: "busy" }
  | { kind: "failed" };

export interface BoardApi {
  nav: () => Promise<NavResponse>;
  state: (query: BoardQuery) => Promise<StateOutcome>;
  saveSearch?: (
    project: string,
    name: string,
    keywords: readonly Keyword[],
  ) => Promise<SavedSearchSaveOutcome>;
  deleteSearch?: (project: string, id: number) => Promise<SavedSearchDeleteOutcome>;
  /** 見せている範囲の取得元の更新を、裏で始める */
  refresh: (query: BoardQuery) => Promise<StartOutcome>;
  /** 全部の案件の取り直しを、裏で始める */
  refetch: () => Promise<StartOutcome>;
  /** 古い課題の件数を数える。控えを読むだけ */
  staleTasks?: (days: number) => Promise<StaleCountOutcome>;
  /** 確かめた件数の古い課題を、手元の控えから消す */
  deleteStaleTasks?: (days: number, expected: number) => Promise<StaleDeleteOutcome>;
  /** 更新の様子。読めなければ null */
  status: () => Promise<RefreshStatus | null>;
}

async function startOutcome(request: () => Promise<Response>): Promise<StartOutcome> {
  let res: Response;
  try {
    res = await request();
  } catch {
    return { kind: "failed" };
  }
  if (res.status === 202) return { kind: "started", status: (await res.json()) as RefreshStatus };
  if (res.status === 409) return { kind: "busy" };
  return { kind: "failed" };
}

export function queryString(query: BoardQuery): string {
  const params = new URLSearchParams({ project: query.project });
  if (query.service !== undefined) params.set("service", query.service);
  if (query.source !== undefined) params.set("source", query.source);
  return params.toString();
}

/** 画面のリンク用のクエリ。PR/MRの絞り込みはサーバーAPIへ送らない。 */
export function pageQueryString(query: BoardQuery): string {
  const params = new URLSearchParams(queryString(query));
  if (query.savedSearch !== undefined) {
    params.delete("service");
    params.delete("source");
    params.delete("pulls");
    params.set("savedSearch", query.savedSearch);
  } else if (query.pulls === "only") {
    params.set("pulls", "only");
  }
  return params.toString();
}

/** 画面の URL のクエリから、範囲を読む。`project` がなければ null */
export function queryFromSearch(search: string): BoardQuery | null {
  const params = new URLSearchParams(search);
  const project = params.get("project");
  if (project === null || project === "") return null;
  const service = params.get("service");
  const source = params.get("source");
  const pulls = params.get("pulls");
  const savedSearch = params.get("savedSearch");
  if (savedSearch !== null && savedSearch !== "") return { project, savedSearch };
  return {
    project,
    ...(service === null ? {} : { service }),
    ...(source === null ? {} : { source }),
    ...(pulls === "only" ? { pulls: "only" as const } : {}),
  };
}

export const httpBoardApi: BoardApi = {
  async nav() {
    const res = await fetch("/api/state");
    if (!res.ok) throw new Error("state");
    return (await res.json()) as NavResponse;
  },
  async state(query) {
    let res: Response;
    try {
      res = await fetch(`/api/state?${queryString(query)}`);
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 404) return { kind: "not-found" };
    if (!res.ok) return { kind: "failed" };
    return { kind: "ok", state: (await res.json()) as BoardState };
  },
  async saveSearch(project, name, keywords) {
    let res: Response;
    try {
      res = await fetch("/api/saved-searches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ project, name, keywords }),
      });
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 201) {
      const body = (await res.json()) as { id: number; name: string; keywords: Keyword[] };
      return { kind: "saved", saved: body };
    }
    if (res.status === 422) return { kind: "invalid" };
    return { kind: "failed" };
  },
  async deleteSearch(project, id) {
    let res: Response;
    try {
      res = await fetch(
        `/api/saved-searches/${encodeURIComponent(String(id))}?project=${encodeURIComponent(project)}`,
        {
          method: "DELETE",
          headers: { "content-type": "application/json" },
        },
      );
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 404) return { kind: "not-found" };
    if (!res.ok) return { kind: "failed" };
    const body = (await res.json()) as { id: number; name: string; keywords: Keyword[] };
    return { kind: "deleted", saved: body };
  },
  refresh(query) {
    return startOutcome(() =>
      fetch("/api/refresh", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // PR/MR だけの絞り込みは画面の中だけのもので、更新の範囲には関係しないので送らない
        body: JSON.stringify({ ...query, pulls: undefined }),
      }),
    );
  },
  refetch() {
    return startOutcome(() =>
      fetch("/api/refetch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
  },
  async staleTasks(days) {
    let res: Response;
    try {
      res = await fetch(`/api/stale-tasks?days=${encodeURIComponent(String(days))}`);
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 422) return { kind: "invalid" };
    if (!res.ok) return { kind: "failed" };
    return { kind: "ok", counts: (await res.json()) as StaleTasksResponse };
  },
  async deleteStaleTasks(days, expected) {
    let res: Response;
    try {
      res = await fetch("/api/stale-tasks/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ days, expected }),
      });
    } catch {
      return { kind: "failed" };
    }
    if (res.status === 200) {
      return { kind: "deleted", result: (await res.json()) as StaleTasksDeleteResponse };
    }
    if (res.status === 409) {
      const body = (await res.json()) as StaleTasksConflict;
      return body.error === "changed"
        ? { kind: "changed", current: body.current }
        : { kind: "busy" };
    }
    return { kind: "failed" };
  },
  async status() {
    try {
      const res = await fetch("/api/refresh");
      return res.ok ? ((await res.json()) as RefreshStatus) : null;
    } catch {
      return null;
    }
  },
};
