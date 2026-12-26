// 課題の画面の経路(docs/画面構成.md「HTTP API」、specs/013-web-task-board/contracts/http.md)。
import { Hono } from "hono";
import type { ErrorResponse } from "../../core/messages";
import type { Db } from "../../db/open";
import { buildBoard, buildNav } from "../board";
import type { ScopeQuery, SyncMemory } from "../board";
import type { RefreshJob } from "../refresh-job";

export interface BoardContext {
  memory: SyncMemory;
  job: RefreshJob;
}

/** クエリを読む。`service` と `source` の両方があるものと、`project` のない範囲は断る */
function queryOf(params: Record<string, string | undefined>): ScopeQuery | "nav" | null {
  const { project, service, source } = params;
  if (project === undefined) {
    return service === undefined && source === undefined ? "nav" : null;
  }
  if (service !== undefined && source !== undefined) return null;
  return {
    project,
    ...(service === undefined ? {} : { service }),
    ...(source === undefined ? {} : { source }),
  };
}

export function stateRoutes(db: Db, context: BoardContext): Hono {
  const routes = new Hono();
  routes.get("/", (c) => {
    const query = queryOf(c.req.query());
    if (query === "nav") return c.json(buildNav(db, context.memory));
    const state =
      query === null ? null : buildBoard(db, query, context.memory, context.job.status());
    return state === null ? c.json<ErrorResponse>({ error: "not-found" }, 404) : c.json(state);
  });
  return routes;
}
