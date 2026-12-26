import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { ErrorResponse } from "../../core/messages";

const NOT_FOUND: ErrorResponse = { error: "not-found" };

/**
 * 画面の静的ファイルを配る。`/assets/*` はファイル名にハッシュが入るので、長く持たせてよい。
 * `/assets/*` でファイルがなければ 404(HTML を JS として読まれないため)。
 * それ以外の `GET` は、ファイルがなければ `index.html` を返し、画面の枠の中で「見つかりません」を出す(research R6)。
 */
export function staticRoutes(webRoot: string): Hono {
  const routes = new Hono();
  // serveStatic の root は、起動した場所からの相対パスだけを受け付ける
  const root = relative(process.cwd(), webRoot) || ".";

  routes.use(
    "/assets/*",
    serveStatic({
      root,
      onFound: (_path, c) => {
        c.header("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  routes.all("/assets/*", (c) => c.json(NOT_FOUND, 404));

  routes.get("*", (c) => {
    try {
      return c.html(readFileSync(join(webRoot, "index.html"), "utf8"));
    } catch {
      return c.json(NOT_FOUND, 404);
    }
  });
  routes.all("*", (c) => c.json(NOT_FOUND, 404));
  return routes;
}
