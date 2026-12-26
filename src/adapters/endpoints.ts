// 取得元ごとの API の呼び先(docs/外部API.md)。上書き(`source.endpoints`)があれば、それを使う。
import type { ResolvedSource } from "../config/settings";

type EndpointSource = Pick<ResolvedSource, "host" | "url" | "endpoints">;

function origin(source: EndpointSource): string {
  return `${new URL(source.url).protocol}//${source.host}`;
}

export function backlogBase(source: EndpointSource): string {
  return source.endpoints?.rest ?? `${origin(source)}/api/v2`;
}

/** REST の呼び先。github.com は api.github.com、それ以外は /api/v3 */
export function githubRestBase(source: EndpointSource): string {
  if (source.endpoints?.rest !== undefined) return source.endpoints.rest;
  return source.host === "github.com" ? "https://api.github.com" : `${origin(source)}/api/v3`;
}

/** GraphQL の呼び先。github.com は api.github.com、それ以外は /api/graphql */
export function githubGraphqlEndpoint(source: EndpointSource): string {
  if (source.endpoints?.graphql !== undefined) return source.endpoints.graphql;
  return source.host === "github.com"
    ? "https://api.github.com/graphql"
    : `${origin(source)}/api/graphql`;
}

export function gitlabBase(source: EndpointSource): string {
  return source.endpoints?.rest ?? `${origin(source)}/api/v4`;
}

export function gitlabGraphqlEndpoint(source: EndpointSource): string {
  return source.endpoints?.graphql ?? `${origin(source)}/api/graphql`;
}

/** 呼び先のホスト。トークンは、このホストにだけ送る(リダイレクトと次のページも、このホストだけ) */
export function hostOf(endpoint: string): string {
  return new URL(endpoint).host;
}
