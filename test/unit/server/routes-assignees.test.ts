import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssigneesResponse } from "../../../src/core/messages";
import type { Task } from "../../../src/core/types";
import { saveCacheSources } from "../../../src/db/cache-write";
import { saveSettings } from "../../../src/db/settings-write";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

function task(id: string, service: Task["service"], assignees: string[]): Task {
  return {
    id,
    kind: "issue",
    service,
    title: "題名",
    status: "open",
    closed: false,
    parentId: null,
    assignees,
    tags: [],
    milestones: [],
    start: null,
    due: null,
    closedAt: null,
    url: "https://github.com/org/front/issues/1",
    updatedAt: "2026-12-10T00:00:00Z",
    refs: [],
    commentRefs: [],
    review: null,
  };
}

const GITHUB = "github:github.com/org/front";
const GITLAB = "gitlab:gitlab.com/group/back";

let t: TestApp;
beforeEach(() => {
  t = makeApp();
  saveSettings(
    t.db,
    {
      projects: [
        { name: "案件A", sources: ["https://github.com/org/front"] },
        {
          name: "案件B",
          sources: ["https://gitlab.com/group/back", "https://github.com/org/front"],
        },
      ],
      credentials: [],
      members: [{ name: "山田 太郎", accounts: ["taro", "t-yamada"] }],
      milestoneGroups: [],
    },
    0,
  );
  const entry = (tasks: Task[]) => ({
    fetchedAt: "2026-12-10T00:00:00Z",
    complete: true,
    commentsSince: null,
    refetch: null,
    tasks,
  });
  saveCacheSources(
    t.db,
    {
      version: 5,
      sources: {
        [GITHUB]: entry([
          task("github:github.com/org/front#1", "github", ["taro", "Hanako"]),
          task("github:github.com/org/front#2", "github", ["zed"]),
        ]),
        [GITLAB]: entry([task("gitlab:gitlab.com/group/back#1", "gitlab", ["t-yamada", "hanako"])]),
      },
    },
    [GITHUB, GITLAB],
    new Set([GITHUB, GITLAB]),
  );
});
afterEach(() => {
  t.close();
  vi.restoreAllMocks();
});

describe("GET /api/assignees(docs/画面構成.md「担当者の名寄せを見る」)", () => {
  it("全案件の控えの課題と対応表の人から、対応表の人、自動の組、決まらない人の順に返す", async () => {
    const res = await t.app.request(`${BASE}/api/assignees`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as AssigneesResponse;
    expect(body.people).toEqual([
      {
        kind: "member",
        displayName: "山田 太郎",
        spellings: [
          { spelling: "t-yamada", service: "gitlab" },
          { spelling: "taro", service: "github" },
        ],
        auto: false,
      },
      {
        kind: "auto",
        displayName: "Hanako",
        spellings: [
          { spelling: "Hanako", service: "github" },
          { spelling: "hanako", service: "gitlab" },
        ],
        auto: true,
      },
      {
        kind: "unmatched",
        displayName: "zed",
        spellings: [{ spelling: "zed", service: "github" }],
        auto: false,
      },
    ]);
  });

  it("2つの案件にある取得元の課題は、1回だけ数える", async () => {
    const body = (await (await t.app.request(`${BASE}/api/assignees`)).json()) as AssigneesResponse;
    const zed = body.people.filter((p) => p.displayName === "zed");
    expect(zed).toHaveLength(1);
  });

  it("外へは通信しない", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await t.app.request(`${BASE}/api/assignees`);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("課題も対応表もなければ、空の一覧を返す", async () => {
    const empty = makeApp();
    try {
      const body = (await (
        await empty.app.request(`${BASE}/api/assignees`)
      ).json()) as AssigneesResponse;
      expect(body.people).toEqual([]);
    } finally {
      empty.close();
    }
  });
});
