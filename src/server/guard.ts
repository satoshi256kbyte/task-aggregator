// Host と Origin の許可リスト、変更系の Content-Type の検査(docs/セキュリティ.md「ネットワークの守り」)。
// 断るときの本文は空にする。
import type { MiddlewareHandler } from "hono";

/** ホスト名だけを照合する。ポート番号は問わない(公開のポートが中の PORT と違っても使えるように) */
const ALLOWED_HOSTNAMES: ReadonlySet<string> = new Set(["127.0.0.1", "localhost"]);

const HOST_HEADER = /^([A-Za-z0-9.-]+)(?::[0-9]{1,5})?$/;

export function isAllowedHost(host: string | undefined): boolean {
  if (host === undefined) return false;
  const match = HOST_HEADER.exec(host);
  return match !== null && ALLOWED_HOSTNAMES.has((match[1] ?? "").toLowerCase());
}

/** `Origin` がないときの扱いは、呼び出し側が決める。ここは、あるときの値だけを見る */
export function isAllowedOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  return url.protocol === "http:" && ALLOWED_HOSTNAMES.has(url.hostname.toLowerCase());
}

/** 本文は空。要求の値を応答に入れないため(docs/セキュリティ.md「断り方」) */
function reject(status: 403 | 415): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

/** `Host` は、ヘッダーがなければ URL のホストを見る(Node のサーバーは、ヘッダーから URL を作る) */
export const hostOriginGuard: MiddlewareHandler = async (c, next) => {
  const host = c.req.header("host") ?? new URL(c.req.url).host;
  if (!isAllowedHost(host)) return reject(403);
  const origin = c.req.header("origin");
  if (origin !== undefined && !isAllowedOrigin(origin)) return reject(403);
  await next();
  return undefined;
};

/** 読むだけのメソッド以外(`POST`、`PUT` など)は、`application/json` だけ。フォームからの送信を断る */
const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

/** 例外は、CSV の取り込みを始める経路だけ。`multipart/form-data` を受け付ける(docs/セキュリティ.md「CSV のアップロード」)。型の検査は経路の側で行う */
const MULTIPART_ROUTE = "/api/csv-imports";

export const jsonOnlyGuard: MiddlewareHandler = async (c, next) => {
  if (c.req.method === "POST" && new URL(c.req.url).pathname === MULTIPART_ROUTE) {
    await next();
    return undefined;
  }
  if (!SAFE_METHODS.has(c.req.method)) {
    const type = (c.req.header("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
    if (type !== "application/json") return reject(415);
  }
  await next();
  return undefined;
};
