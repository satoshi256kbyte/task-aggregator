// 古い課題の削除の経路(docs/画面構成.md「HTTP API」、docs/機能-古い課題の削除.md)。
// 手元の控えの行だけを扱い、外へは通信しない。`POST` は Web 画面の「削除する」からだけ呼ぶ。
import { Hono } from "hono";
import type {
  StaleTasksConflict,
  StaleTasksDeleteResponse,
  StaleTasksResponse,
  ValidationErrorResponse,
} from "../../core/messages";
import { isStaleDays } from "../../core/stale-tasks";
import { countStaleTasks, deleteStaleTasks } from "../../db/stale-tasks";
import type { StaleCounts } from "../../db/stale-tasks";
import type { Db } from "../../db/open";
import { loadBoardSettings } from "../board";
import type { Logger } from "../log";
import type { RefreshJob } from "../refresh-job";

const invalid = (path: string): ValidationErrorResponse => ({
  errors: [{ path, code: "shape" }],
});

interface Eligible {
  key: string;
  label: string;
  projectName?: string;
}

/**
 * 対象にしてよい取得元。Backlog の CSV の取得元は除く(更新のたびにファイルで置き換わるため)。
 * 案件のキーで控えが分かれている取得元は、案件の名前を添える。控えのキーごとに1つ
 */
function eligibleSources(db: Db): Eligible[] {
  const seen = new Set<string>();
  const result: Eligible[] = [];
  for (const project of loadBoardSettings(db).projects) {
    for (const source of project.sources) {
      if (source.csv !== undefined || seen.has(source.key)) continue;
      seen.add(source.key);
      result.push({
        key: source.key,
        label: source.label,
        ...(project.key === undefined ? {} : { projectName: project.name }),
      });
    }
  }
  return result;
}

function responseOf(days: number, eligible: readonly Eligible[], counts: StaleCounts) {
  const byKey = new Map(counts.sources.map((s) => [s.cacheKey, s.count]));
  const body: StaleTasksResponse = {
    days,
    sources: eligible.map((source) => ({
      sourceKey: source.key,
      ...(source.projectName === undefined ? {} : { projectName: source.projectName }),
      label: source.label,
      count: byKey.get(source.key) ?? 0,
    })),
    total: counts.total,
    cacheTotal: counts.cacheTotal,
  };
  return body;
}

export interface StaleTasksDeps {
  db: Db;
  job: RefreshJob;
  logger: Logger;
  now: () => Date;
}

const todayOf = (now: () => Date): string => now().toISOString().slice(0, 10);

export function staleTasksRoutes({ db, job, logger, now }: StaleTasksDeps): Hono {
  const routes = new Hono();

  routes.get("/", (c) => {
    const raw = c.req.query("days");
    const days = raw !== undefined && /^\d{1,5}$/.test(raw) ? Number(raw) : Number.NaN;
    if (!isStaleDays(days)) return c.json(invalid("days"), 422);
    const eligible = eligibleSources(db);
    const counts = countStaleTasks(
      db,
      eligible.map((s) => s.key),
      todayOf(now),
      days,
    );
    return c.json(responseOf(days, eligible, counts));
  });

  routes.post("/delete", async (c) => {
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json(invalid(""), 422);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json(invalid(""), 422);
    }
    const { days, expected } = body as Record<string, unknown>;
    if (!isStaleDays(days)) return c.json(invalid("days"), 422);
    if (typeof expected !== "number" || !Number.isInteger(expected) || expected < 0) {
      return c.json(invalid("expected"), 422);
    }
    if (job.status().running) return c.json<StaleTasksConflict>({ error: "busy" }, 409);

    const eligible = eligibleSources(db);
    const result = deleteStaleTasks(
      db,
      eligible.map((s) => s.key),
      todayOf(now),
      days,
      expected,
    );
    if (result.kind === "changed") {
      return c.json<StaleTasksConflict>(
        { error: "changed", current: responseOf(days, eligible, result.counts) },
        409,
      );
    }
    if (result.deleted > 0) job.markChanged();
    // 件数だけを出す。題名、URL、取得元の URL は入れない
    logger.info(
      `古い課題を削除しました(${String(result.deleted)}件、残り${String(result.remaining)}件)`,
    );
    return c.json<StaleTasksDeleteResponse>({
      deleted: result.deleted,
      remaining: result.remaining,
    });
  });

  return routes;
}
