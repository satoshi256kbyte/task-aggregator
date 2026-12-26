// 呼び先の上書きを、取得元に付ける(docs/外部API.md「呼び先の上書き」)。トークンの選び方は変えない。
import type { ApiOverrides } from "./env";
import type { ResolvedSource } from "./settings";

export function withApiOverrides(source: ResolvedSource, overrides: ApiOverrides): ResolvedSource {
  const pick = (): { rest: string | undefined; graphql?: string | undefined } => {
    switch (source.service) {
      case "backlog":
        return { rest: overrides.backlog };
      case "github":
        return { rest: overrides.githubRest, graphql: overrides.githubGraphql };
      case "gitlab":
        return { rest: overrides.gitlab, graphql: overrides.gitlabGraphql };
    }
  };
  const picked = pick();
  const endpoints: { rest?: string; graphql?: string } = {};
  if (picked.rest !== undefined) endpoints.rest = picked.rest;
  if (picked.graphql !== undefined) endpoints.graphql = picked.graphql;
  return Object.keys(endpoints).length === 0 ? source : { ...source, endpoints };
}
