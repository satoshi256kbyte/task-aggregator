// 認証スロット。いまは何もしない(`allowAll`)。あとで認証を足すときは、この関数を差し替え、ルートには手を入れない
// (docs/全体構成.md「認証のミドルウェア層」)。
import type { MiddlewareHandler } from "hono";

export type AuthSlot = MiddlewareHandler;

export const allowAll: AuthSlot = async (_c, next) => {
  await next();
};
