// 課題の画面の経路(docs/画面構成.md「HTTP API」、specs/013-web-task-board/contracts/http.md)。
import { Hono } from "hono";
import type {
  CsvImportSummary,
  ErrorResponse,
  ValidationErrorResponse,
  ViewScope,
} from "../../core/messages";
import type { Db } from "../../db/open";
import { buildBoard, buildNav, loadBoardSettings } from "../board";
import type { ScopeQuery, SyncMemory } from "../board";
import type { RefreshJob, RefreshWork } from "../refresh-job";
import { refetchWork, refreshWork } from "../sync-runner";
import type { SyncEnv } from "../sync-runner";
import type { RateLimitGate } from "../sync/refresh";

export interface BoardContext {
  memory: SyncMemory;
  job: RefreshJob;
  gate: RateLimitGate;
  /** この起動でマイグレーションが控えを作り直したか */
  cacheRebuilt: boolean;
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

const NO_CSV_IMPORT: CsvImportSummary = { running: false, done: 0, total: 0, waiting: 0 };

export function stateRoutes(
  db: Db,
  context: BoardContext,
  csvImport: () => CsvImportSummary = () => NO_CSV_IMPORT,
): Hono {
  const routes = new Hono();
  routes.get("/", (c) => {
    const query = queryOf(c.req.query());
    if (query === "nav")
      return c.json(buildNav(db, context.memory, context.cacheRebuilt, csvImport()));
    const state =
      query === null ? null : buildBoard(db, query, context.memory, context.job.status());
    return state === null ? c.json<ErrorResponse>({ error: "not-found" }, 404) : c.json(state);
  });
  return routes;
}

const shape = (path: string): ValidationErrorResponse => ({ errors: [{ path, code: "shape" }] });

/** 本文 `{ project, service?, source? }` を読む。形が違えば、場所を返す */
function refreshBody(body: unknown): ScopeQuery | { invalid: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { invalid: "" };
  const { project, service, source } = body as Record<string, unknown>;
  if (typeof project !== "string") return { invalid: "project" };
  if (service !== undefined && typeof service !== "string") return { invalid: "service" };
  if (source !== undefined && typeof source !== "string") return { invalid: "source" };
  if (service !== undefined && source !== undefined) return { invalid: "source" };
  return {
    project,
    ...(service === undefined ? {} : { service }),
    ...(source === undefined ? {} : { source }),
  };
}

/** 範囲を、案件の取得元から決める。案件にないサービスと取得元は null */
function scopeOf(db: Db, query: ScopeQuery): ViewScope | null {
  const project = loadBoardSettings(db).projects.find((p) => p.name === query.project);
  if (project === undefined) return null;
  if (query.source !== undefined) {
    return project.sources.some((s) => s.key === query.source)
      ? { kind: "source", sourceKey: query.source }
      : null;
  }
  if (query.service !== undefined) {
    const found = project.sources.find((s) => s.service === query.service);
    return found === undefined ? null : { kind: "service", service: found.service };
  }
  return { kind: "project" };
}

/** `GET`、`POST /api/refresh` と `POST /api/refetch`。どちらも裏で進め、始めたら 202 を返す */
export function syncRoutes(context: BoardContext, sync: SyncEnv): { refresh: Hono; refetch: Hono } {
  const begin = (work: RefreshWork) =>
    context.job.start(work) ? { started: true as const } : { started: false as const };

  const refresh = new Hono();
  refresh.get("/", (c) => c.json(context.job.status()));
  refresh.post("/", async (c) => {
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json(shape(""), 422);
    }
    const query = refreshBody(body);
    if ("invalid" in query) return c.json(shape(query.invalid), 422);
    const scope = scopeOf(sync.db, query);
    if (scope === null) return c.json<ErrorResponse>({ error: "not-found" }, 404);
    if (context.job.status().running) return c.body(null, 409);
    const work = refreshWork(sync, query.project, scope);
    if (work === null) return c.json<ErrorResponse>({ error: "not-found" }, 404);
    const { started } = begin(work);
    return started ? c.json(context.job.status(), 202) : c.body(null, 409);
  });

  const refetch = new Hono();
  refetch.post("/", (c) => {
    if (context.job.status().running) return c.body(null, 409);
    const { started } = begin(refetchWork(sync));
    return started ? c.json(context.job.status(), 202) : c.body(null, 409);
  });
  return { refresh, refetch };
}
