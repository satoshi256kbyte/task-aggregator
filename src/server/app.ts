// Hono アプリを組む。処理の順は `/healthz` → Host/Origin ガード → Content-Type の検査 → 認証スロット → ルート
// (docs/全体構成.md、contracts/http.md)。テストは `app.request()` で、ポートを開かずに行う。
import { Hono } from "hono";
import type { ErrorResponse } from "../core/messages";
import type { Db } from "../db/open";
import { allowAll } from "./auth";
import type { AuthSlot } from "./auth";
import { hostOriginGuard, jsonOnlyGuard } from "./guard";
import type { Logger } from "./log";
import { lastFetchedAt } from "../db/cache-read";
import { buildBoard, emptySyncMemory, loadBoardSettings } from "./board";
import { mcpRoutes } from "../mcp/http";
import type { McpReader } from "../mcp/reader";
import { RefreshJob } from "./refresh-job";
import { stateRoutes, syncRoutes } from "./routes/board";
import { RateLimitGate } from "./sync/refresh";
import { readApiOverrides } from "../config/env";
import type { ApiOverrides } from "../config/env";
import type { BoardContext } from "./routes/board";
import { assigneesRoutes } from "./routes/assignees";
import { envPresenceRoutes } from "./routes/env-presence";
import { healthRoutes } from "./routes/health";
import { settingsRoutes } from "./routes/settings";
import { savedSearchRoutes } from "./routes/saved-searches";
import { staleTasksRoutes } from "./routes/stale-tasks";
import { csvImportRoutes } from "./routes/csv-imports";
import { CsvImportManager } from "./csv-import";
import { staticRoutes } from "./routes/static";

const CONTENT_SECURITY_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; " +
  "img-src 'self'; connect-src 'self'";

export interface AppOptions {
  db: Db;
  /** ビルドした画面(`index.html` と `assets/`)の場所 */
  webRoot: string;
  logger: Logger;
  /** トークンの有無を調べる環境変数。`src/config/env.ts` の側で読んだもの */
  env: Readonly<Record<string, string | undefined>>;
  /** 認証スロット。あとで認証を足すときに差し替える */
  auth?: AuthSlot;
  /** 更新の様子と、直近の更新の結果。なければ、ここで作る */
  board?: BoardContext;
  /** API の呼び先の上書き。なければ `env` から読み、外れた値は使わない(起動の検査は main が行う) */
  apiOverrides?: ApiOverrides;
  /** 今。古い課題の削除の「今日」(UTC)を決める。なければ実際の時刻 */
  now?: () => Date;
}

export function createApp(options: AppOptions): Hono {
  const app = new Hono();
  const board: BoardContext = options.board ?? {
    memory: emptySyncMemory(),
    job: new RefreshJob({
      now: () => new Date(),
      initialGeneration: lastFetchedAt(options.db),
      onUnexpected: (error) => {
        options.logger.error(
          error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
        );
      },
    }),
    gate: new RateLimitGate(),
    cacheRebuilt: false,
  };
  const overrides = options.apiOverrides ?? overridesOf(options.env);
  const sync = syncRoutes(board, {
    db: options.db,
    env: options.env,
    overrides,
    memory: board.memory,
    logger: options.logger,
    gate: board.gate,
  });

  const csvImports = new CsvImportManager({
    db: options.db,
    job: board.job,
    logger: options.logger,
    now: options.now ?? (() => new Date()),
  });

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    if (c.res.headers.get("Content-Type")?.startsWith("text/html")) {
      c.header("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    }
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
  });

  app.route("/", healthRoutes());

  app.use("*", hostOriginGuard);
  app.use("*", jsonOnlyGuard);
  app.use("*", options.auth ?? allowAll);

  app.route("/api/settings", settingsRoutes(options.db));
  app.route("/api/saved-searches", savedSearchRoutes(options.db));
  app.route("/api/env-presence", envPresenceRoutes(options.db, options.env));
  app.route("/api/assignees", assigneesRoutes(options.db));
  app.route(
    "/api/state",
    stateRoutes(options.db, board, () => csvImports.summary()),
  );
  app.route("/api/refresh", sync.refresh);
  app.route("/api/refetch", sync.refetch);
  app.route(
    "/api/stale-tasks",
    staleTasksRoutes({
      db: options.db,
      job: board.job,
      logger: options.logger,
      now: options.now ?? (() => new Date()),
    }),
  );
  app.route("/api/csv-imports", csvImportRoutes(csvImports));
  app.all("/api/*", (c) => c.json<ErrorResponse>({ error: "not-found" }, 404));
  // MCP も、Host/Origin ガードと認証スロットのあと(docs/セキュリティ.md)。読む口は、画面と同じ関数で作る
  app.route("/mcp", mcpRoutes(mcpReader(options.db, board)));
  app.route("/", staticRoutes(options.webRoot));

  app.onError((error, c) => {
    // エラーの文に、トークンの値が入っていても、logger が消す
    options.logger.error(`${error.name}: ${error.message}`);
    return c.json<ErrorResponse>({ error: "internal-error" }, 500);
  });
  return app;
}

function overridesOf(env: Readonly<Record<string, string | undefined>>): ApiOverrides {
  const read = readApiOverrides(env);
  return read.ok ? read.value : {};
}

/** MCP に渡す読む口。課題の並び、名寄せ、開いてよい URL、取得元ごとのエラーを、画面と同じにする */
function mcpReader(db: Db, board: BoardContext): McpReader {
  return {
    projects: () =>
      loadBoardSettings(db).projects.map((project) => ({
        name: project.name,
        ...(project.key === undefined ? {} : { key: project.key }),
        // 取得元の URL と CSV の場所は渡さない
        sources: project.sources.map((s) => ({ key: s.key, service: s.service, label: s.label })),
      })),
    board: (project) => buildBoard(db, { project }, board.memory, board.job.status()),
  };
}
