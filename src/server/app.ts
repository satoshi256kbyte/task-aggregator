// Hono アプリを組む。処理の順は `/healthz` → Host/Origin ガード → Content-Type の検査 → 認証スロット → ルート
// (docs/全体構成.md、contracts/http.md)。テストは `app.request()` で、ポートを開かずに行う。
import { Hono } from "hono";
import type { ErrorResponse } from "../core/messages";
import type { Db } from "../db/open";
import { allowAll } from "./auth";
import type { AuthSlot } from "./auth";
import { hostOriginGuard, jsonOnlyGuard } from "./guard";
import type { Logger } from "./log";
import { envPresenceRoutes } from "./routes/env-presence";
import { healthRoutes } from "./routes/health";
import { settingsRoutes } from "./routes/settings";
import { staticRoutes } from "./routes/static";

export interface AppOptions {
  db: Db;
  /** ビルドした画面(`index.html` と `assets/`)の場所 */
  webRoot: string;
  logger: Logger;
  /** トークンの有無を調べる環境変数。`src/config/env.ts` の側で読んだもの */
  env: Readonly<Record<string, string | undefined>>;
  /** 認証スロット。あとで認証を足すときに差し替える */
  auth?: AuthSlot;
}

export function createApp(options: AppOptions): Hono {
  const app = new Hono();

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
  });

  app.route("/", healthRoutes());

  app.use("*", hostOriginGuard);
  app.use("*", jsonOnlyGuard);
  app.use("*", options.auth ?? allowAll);

  app.route("/api/settings", settingsRoutes(options.db));
  app.route("/api/env-presence", envPresenceRoutes(options.db, options.env));
  app.all("/api/*", (c) => c.json<ErrorResponse>({ error: "not-found" }, 404));
  app.route("/", staticRoutes(options.webRoot));

  app.onError((error, c) => {
    // エラーの文に、トークンの値が入っていても、logger が消す
    options.logger.error(`${error.name}: ${error.message}`);
    return c.json<ErrorResponse>({ error: "internal-error" }, 500);
  });
  return app;
}
