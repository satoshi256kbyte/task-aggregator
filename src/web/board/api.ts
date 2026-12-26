// 課題の画面とサーバーのやり取り(docs/画面構成.md「HTTP API」)。同じサーバーの /api だけを呼ぶ。
import type { BoardState, NavResponse } from "../../core/messages";

/** URL のクエリで持つ、見せている範囲(docs/画面構成.md「画面の経路」) */
export interface BoardQuery {
  project: string;
  service?: string;
  source?: string;
}

export type StateOutcome =
  { kind: "ok"; state: BoardState } | { kind: "not-found" } | { kind: "failed" };

export interface BoardApi {
  nav: () => Promise<NavResponse>;
  state: (query: BoardQuery) => Promise<StateOutcome>;
}

export function queryString(query: BoardQuery): string {
  const params = new URLSearchParams({ project: query.project });
  if (query.service !== undefined) params.set("service", query.service);
  if (query.source !== undefined) params.set("source", query.source);
  return params.toString();
}

/** 画面の URL のクエリから、範囲を読む。`project` がなければ null */
export function queryFromSearch(search: string): BoardQuery | null {
  const params = new URLSearchParams(search);
  const project = params.get("project");
  if (project === null || project === "") return null;
  const service = params.get("service");
  const source = params.get("source");
  return {
    project,
    ...(service === null ? {} : { service }),
    ...(source === null ? {} : { source }),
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
};
