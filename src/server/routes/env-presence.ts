import { Hono } from "hono";
import { envPresence } from "../../config/env-presence";
import type { EnvPresenceResponse, ValidationErrorResponse } from "../../core/messages";
import type { Db } from "../../db/open";
import { readSettings } from "../../db/settings-read";

/**
 * `GET /api/env-presence`。名前は受け取らず、保存済みの設定から決める(docs/画面構成.md「HTTP API」)。
 * 環境変数の map は、起動のときに `src/config/env.ts` の側から渡す。
 */
export function envPresenceRoutes(db: Db, env: Readonly<Record<string, string | undefined>>): Hono {
  const routes = new Hono();
  routes.get("/", (c) => {
    const result = envPresence(readSettings(db).settings, env);
    if (!result.ok) return c.json<ValidationErrorResponse>({ errors: result.errors }, 422);
    return c.json<EnvPresenceResponse>(result.value);
  });
  return routes;
}
