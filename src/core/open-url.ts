// 元の課題を開いてよい URL かを決める(docs/画面構成.md「openUrl」、docs/セキュリティ.md)。
// 拡張機能と Web のサーバーの両方が使う。URL を作らず、控えの URL を検査するだけ。
import type { ResolvedSource } from "../config/settings";

function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** ポートの書き方の違い(省略とデフォルト値)をなくして比べる */
function effectivePort(url: URL): string {
  if (url.port !== "") return url.port;
  return url.protocol === "https:" ? "443" : "80";
}

/** `https://`、ユーザー情報なし、hostname(小文字)とポートが取得元と完全に同じときだけ true */
function matchesSource(url: URL, source: Pick<ResolvedSource, "url">): boolean {
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  const base = parse(source.url);
  if (base === null) return false;
  return (
    url.hostname.toLowerCase() === base.hostname.toLowerCase() &&
    effectivePort(url) === effectivePort(base)
  );
}

/** タスクの URL が、取得元の元の課題を開いてよい URL ならそのまま、そうでなければ null(docs/セキュリティ.md) */
export function openableUrl(raw: string, source: Pick<ResolvedSource, "url">): string | null {
  const url = parse(raw);
  return url !== null && matchesSource(url, source) ? raw : null;
}
