import { Hono } from "hono";

/** 起動の確認。中身を返さない。Host と Origin の検査と認証スロットの前に置く(docs/コンテナ.md「起動の確認」) */
export function healthRoutes(): Hono {
  const routes = new Hono();
  routes.get("/healthz", (c) => c.body(null, 200));
  return routes;
}
