import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fetchBacklog } from "../../../src/adapters/backlog";
import { fetchGithub } from "../../../src/adapters/github";
import { fetchGithubReviews } from "../../../src/adapters/review-github";
import { fetchGitlab } from "../../../src/adapters/gitlab";
import { fetchGitlabReviews } from "../../../src/adapters/review-gitlab";
import { withApiOverrides } from "../../../src/config/api-base";
import { readApiOverrides } from "../../../src/config/env";
import { failureOf, makeSource, useMsw } from "../../helpers/msw";

const server = useMsw();

describe("readApiOverrides(docs/外部API.md「呼び先の上書き」)", () => {
  it("どれもなければ、上書きはない", () => {
    expect(readApiOverrides({})).toEqual({ ok: true, value: {} });
  });

  it("4つの環境変数を読む。空の文字列は、ないものとする", () => {
    expect(
      readApiOverrides({
        BACKLOG_API_BASE_URL: "http://127.0.0.1:9000/api/v2",
        GITHUB_API_BASE_URL: "http://localhost:9001",
        GITHUB_GRAPHQL_URL: "https://ghe.example.com/api/graphql",
        GITLAB_API_BASE_URL: "",
      }),
    ).toEqual({
      ok: true,
      value: {
        backlog: "http://127.0.0.1:9000/api/v2",
        githubRest: "http://localhost:9001",
        githubGraphql: "https://ghe.example.com/api/graphql",
      },
    });
  });

  it("GitLab の GraphQL は、末尾の /api/v4 を /api/graphql に替える", () => {
    expect(readApiOverrides({ GITLAB_API_BASE_URL: "http://127.0.0.1:9002/api/v4" })).toEqual({
      ok: true,
      value: {
        gitlab: "http://127.0.0.1:9002/api/v4",
        gitlabGraphql: "http://127.0.0.1:9002/api/graphql",
      },
    });
  });

  it.each([
    ["BACKLOG_API_BASE_URL", "http://example.com/api/v2"],
    ["BACKLOG_API_BASE_URL", "https://example.com/api/v2/"],
    ["GITHUB_API_BASE_URL", "ftp://127.0.0.1"],
    ["GITHUB_API_BASE_URL", "https://user:pass@example.com"],
    ["GITHUB_GRAPHQL_URL", "https://example.com/graphql?x=1"],
    ["GITHUB_GRAPHQL_URL", "not a url"],
    ["GITLAB_API_BASE_URL", "http://127.0.0.1:9002/api"],
  ])("%s の外れた値(%s)は、名前だけを返して値を返さない", (name, value) => {
    const result = readApiOverrides({ [name]: value });
    expect(result).toEqual({ ok: false, invalid: [name] });
    expect(JSON.stringify(result)).not.toContain(value);
  });
});

describe("上書きしたときの呼び先(T007)", () => {
  it("上書きがなければ、取得元はそのまま", () => {
    const source = makeSource("github", "https://github.com/o/r");
    expect(withApiOverrides(source, {})).toEqual(source);
  });

  it("Backlog は上書きした呼び先を呼び、トークンを上書きしたホストにだけ送る", async () => {
    const seen: string[] = [];
    server.use(
      http.get("http://127.0.0.1:9000/api/v2/projects/PROJ", ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json({ id: 1 });
      }),
      http.get("http://127.0.0.1:9000/api/v2/issues", ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json([]);
      }),
    );
    const source = withApiOverrides(
      makeSource("backlog", "https://example.backlog.com/projects/PROJ"),
      { backlog: "http://127.0.0.1:9000/api/v2" },
    );
    const result = await fetchBacklog(source, "backlog-key", { since: null });
    expect(result.tasks).toEqual([]);
    expect(seen.every((url) => url.startsWith("http://127.0.0.1:9000/api/v2/"))).toBe(true);
  });

  it("GitHub の REST は上書きした呼び先を呼び、次のページが別のホストなら止める", async () => {
    server.use(
      http.get("http://localhost:9001/repos/o/r/issues", () =>
        HttpResponse.json([], {
          headers: { link: '<https://api.github.com/repos/o/r/issues?page=2>; rel="next"' },
        }),
      ),
    );
    const source = withApiOverrides(makeSource("github", "https://github.com/o/r"), {
      githubRest: "http://localhost:9001",
    });
    const failure = await failureOf(fetchGithub(source, "gh-token", { since: null }));
    expect(failure.error.kind).toBe("forbiddenUrl");
  });

  it("GitHub の GraphQL は GITHUB_GRAPHQL_URL を呼ぶ", async () => {
    let called = false;
    server.use(
      http.post("http://127.0.0.1:9003/graphql", () => {
        called = true;
        return HttpResponse.json({
          data: {
            repository: {
              pullRequests: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
            },
          },
        });
      }),
    );
    const source = withApiOverrides(makeSource("github", "https://github.com/o/r"), {
      githubGraphql: "http://127.0.0.1:9003/graphql",
    });
    await fetchGithubReviews(source, "gh-token");
    expect(called).toBe(true);
  });

  it("GitLab の REST と GraphQL は、上書きから作った呼び先を呼ぶ", async () => {
    const seen: string[] = [];
    server.use(
      http.get("http://127.0.0.1:9002/api/v4/projects/g%2Fp/issues", ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json([]);
      }),
      http.get("http://127.0.0.1:9002/api/v4/projects/g%2Fp/merge_requests", ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json([]);
      }),
      http.post("http://127.0.0.1:9002/api/graphql", ({ request }) => {
        seen.push(request.url);
        return HttpResponse.json({
          data: {
            project: {
              mergeRequests: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
            },
          },
        });
      }),
    );
    const source = withApiOverrides(makeSource("gitlab", "https://gitlab.com/g/p"), {
      gitlab: "http://127.0.0.1:9002/api/v4",
      gitlabGraphql: "http://127.0.0.1:9002/api/graphql",
    });
    await fetchGitlab(source, "gl-token", { since: null });
    await fetchGitlabReviews(source, "gl-token");
    expect(seen.length).toBe(3);
    expect(seen.every((url) => url.startsWith("http://127.0.0.1:9002/"))).toBe(true);
  });
});
