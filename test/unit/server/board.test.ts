import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { RefreshStatus, SettingsDocument } from "../../../src/core/messages";
import type { SourceCache, Task } from "../../../src/core/types";
import { readCache } from "../../../src/db/cache-read";
import { saveCacheSources } from "../../../src/db/cache-write";
import { loadMigrations, migrate } from "../../../src/db/migrate";
import { openDatabase } from "../../../src/db/open";
import type { Db } from "../../../src/db/open";
import { saveSettings } from "../../../src/db/settings-write";
import { buildBoard, buildNav, emptySyncMemory } from "../../../src/server/board";

let dir: string;
let db: Db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tmt-board-"));
  db = openDatabase(join(dir, "app.db"));
  migrate(db, loadMigrations());
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const settings: SettingsDocument = {
  projects: [
    {
      name: "案件A",
      sources: [
        "https://github.com/org/front",
        "https://gitlab.example.co.jp/client/app",
        "https://example.backlog.com/projects/PROJ_A",
      ],
    },
    { name: "案件B", key: "B", sources: ["https://github.com/org/front"] },
  ],
  credentials: [
    { urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GITLAB_TOKEN_X" },
  ],
  members: [{ name: "山田 太郎", accounts: ["taro", "t-yamada"] }],
  milestoneGroups: [{ name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] }],
};

const FRONT = "github:github.com/org/front";
const BACKLOG = "backlog:example.backlog.com/projects/PROJ_A";

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    kind: "issue",
    service: "github",
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    parentId: null,
    assignees: ["taro"],
    tags: [],
    milestones: [],
    start: null,
    due: "2026-12-20",
    closedAt: null,
    url: "https://github.com/org/front/issues/1",
    updatedAt: "2026-12-10T00:00:00Z",
    refs: ["github:github.com/org/front#2"],
    commentRefs: [],
    review: null,
    ...over,
  };
}

const entry = (tasks: Task[]): SourceCache => ({
  fetchedAt: "2026-12-10T00:00:00Z",
  complete: true,
  tasks,
  commentsSince: null,
  refetch: null,
});

const idle: RefreshStatus = {
  running: false,
  done: 0,
  total: 0,
  generation: 0,
  finishedAt: null,
  failed: [],
};

function seed(): void {
  saveSettings(db, settings, 0);
  saveCacheSources(
    db,
    {
      version: 5,
      sources: {
        [FRONT]: entry([
          task("github:github.com/org/front#1"),
          task("github:github.com/org/front#2", {
            kind: "pull_request",
            due: null,
            assignees: ["t-yamada", "zed"],
            tags: [],
            milestones: [],
            url: "https://evil.example/x",
          }),
        ]),
      },
    },
    [FRONT],
    new Set([FRONT, `B@${FRONT}`, BACKLOG]),
  );
}

describe("buildNav(docs/画面構成.md「ナビゲーション」)", () => {
  it("案件ごとに、取得元のあるサービスだけを、Backlog、GitHub、GitLab の順で並べる", () => {
    seed();
    const nav = buildNav(db, emptySyncMemory());
    expect(nav.projects.map((p) => p.name)).toEqual(["案件A", "案件B"]);
    expect(nav.projects[0]?.services.map((s) => s.service)).toEqual([
      "backlog",
      "github",
      "gitlab",
    ]);
    expect(nav.projects[0]?.services[2]?.sources[0]).toMatchObject({
      key: "gitlab:gitlab.example.co.jp/client/app",
      label: "client/app(gitlab.example.co.jp)",
      url: "https://gitlab.example.co.jp/client/app",
      failed: false,
    });
    expect(nav.projects[1]?.services[0]?.sources[0]?.key).toBe(`B@${FRONT}`);
    expect(nav.missingConnections).toEqual([]);
    expect(nav.refetch).toEqual({
      api: { backlog: 1, github: 2, gitlab: 1 },
      csv: 0,
    });
  });

  it("CSV は API と分けて数え、ファイルの場所を応答へ含めない", () => {
    saveSettings(
      db,
      {
        projects: [
          {
            name: "CSV案件",
            sources: [
              { url: "https://example.backlog.com/projects/CSV", csv: "/csv/issues.csv" },
              "https://github.com/org/front",
            ],
          },
        ],
        credentials: [],
        members: [],
        milestoneGroups: [],
      },
      0,
    );
    const nav = buildNav(db, emptySyncMemory());
    expect(nav.refetch).toEqual({
      api: { backlog: 0, github: 1, gitlab: 0 },
      csv: 1,
    });
    expect(JSON.stringify(nav)).not.toContain("/csv/issues.csv");
  });

  it("前回の取得が失敗した取得元に印を付ける", () => {
    seed();
    const memory = emptySyncMemory();
    memory.errors.set(FRONT, { kind: "auth", status: 401 });
    const nav = buildNav(db, memory);
    expect(nav.projects[0]?.services[1]?.sources[0]?.failed).toBe(true);
  });

  it("取得元が1つもない案件は並べず、名前を伝える", () => {
    seed();
    db.prepare("INSERT INTO projects (position, name) VALUES (9, '空の案件')").run();
    const nav = buildNav(db, emptySyncMemory());
    expect(nav.projects.map((p) => p.name)).toEqual(["案件A", "案件B"]);
    expect(nav.missingConnections).toEqual(["空の案件"]);
  });
});

describe("buildBoard(docs/画面構成.md「state の中身」)", () => {
  it("知らない案件と、案件にない取得元は null", () => {
    seed();
    expect(buildBoard(db, { project: "ない" }, emptySyncMemory(), idle)).toBeNull();
    expect(
      buildBoard(db, { project: "案件B", source: BACKLOG }, emptySyncMemory(), idle),
    ).toBeNull();
    expect(
      buildBoard(db, { project: "案件A", service: "redmine" }, emptySyncMemory(), idle),
    ).toBeNull();
  });

  it("範囲を付けて、案件の全部の課題と取得元の状態を返す。一度も取っていない取得元は fetchedAt が null", () => {
    seed();
    const state = buildBoard(db, { project: "案件A", service: "github" }, emptySyncMemory(), idle);
    expect(state?.scope).toEqual({ kind: "service", service: "github" });
    expect(state?.tasks).toHaveLength(2);
    const backlog = state?.sources.find((s) => s.sourceKey === BACKLOG);
    expect(backlog?.fetchedAt).toBeNull();
    expect(state?.refresh).toEqual(idle);
  });

  it("担当者は名寄せした名前で入り、元の表記は名寄せの選択肢(assigneeChoices)だけに入る。参照は入らない", () => {
    seed();
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    const pull = state?.tasks.find((t) => t.kind === "pull_request");
    expect(pull?.assigneeNames).toEqual(["山田 太郎", "zed"]);
    const text = JSON.stringify(state);
    expect(text).not.toContain('"assignees"');
    expect(text).not.toContain('"refs"');
    // 元の表記は、名寄せで選ぶために、設計 PR で決めた assigneeChoices にだけ入れる(docs/画面構成.md)
    expect(pull?.assigneeChoices?.[0]).toEqual({
      displayName: "山田 太郎",
      spellings: ["taro", "t-yamada"],
    });
    const withoutChoices = JSON.stringify(
      state?.tasks.map((task) => ({ ...task, assigneeChoices: undefined })),
    );
    expect(withoutChoices).not.toContain("t-yamada");
  });

  it("マイルストーンは組の題に置き換わり、元の名前は milestoneChoices だけに入る。控えは元の名前のまま(match-milestones/filter-by-group)", () => {
    seed();
    saveCacheSources(
      db,
      {
        version: 5,
        sources: {
          [FRONT]: entry([
            task("github:github.com/org/front#1", { milestones: ["release-1.2"] }),
            task("github:github.com/org/front#3", { milestones: ["v1.2 リリース", "別"] }),
          ]),
        },
      },
      [FRONT],
      new Set([FRONT]),
    );
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    const byId = (id: string) => state?.tasks.find((t) => t.id === id);
    expect(byId("github:github.com/org/front#1")?.milestones).toEqual(["v1.2"]);
    expect(byId("github:github.com/org/front#3")?.milestones).toEqual(["v1.2", "別"]);
    expect(byId("github:github.com/org/front#3")?.milestoneChoices).toEqual([
      { displayName: "v1.2", spellings: ["v1.2 リリース", "release-1.2"] },
      { displayName: "別", spellings: ["別"] },
    ]);
    expect(readCache(db).sources[FRONT]?.tasks.map((t) => t.milestones)).toEqual([
      ["release-1.2"],
      ["v1.2 リリース", "別"],
    ]);
  });

  it("組を消して保存すると、元のマイルストーンごとの名前に戻る(match-milestones/remove-group)", () => {
    seed();
    saveCacheSources(
      db,
      {
        version: 5,
        sources: {
          [FRONT]: entry([task("github:github.com/org/front#1", { milestones: ["release-1.2"] })]),
        },
      },
      [FRONT],
      new Set([FRONT]),
    );
    saveSettings(db, { ...settings, milestoneGroups: [] }, 1);
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    expect(state?.tasks[0]?.milestones).toEqual(["release-1.2"]);
  });

  it("openUrl は、取得元と同じホストの https:// のタスクにだけ付ける", () => {
    seed();
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    const issue = state?.tasks.find((t) => t.kind === "issue");
    const pull = state?.tasks.find((t) => t.kind === "pull_request");
    expect(issue?.openUrl).toBe("https://github.com/org/front/issues/1");
    expect(pull !== undefined && "openUrl" in pull).toBe(false);
    expect(JSON.stringify(state)).not.toContain("evil.example");
  });

  it("キーのある案件は、`<キー>@` の控えを使う", () => {
    seed();
    const state = buildBoard(db, { project: "案件B" }, emptySyncMemory(), idle);
    expect(state?.tasks).toEqual([]);
    expect(state?.sources.map((s) => s.sourceKey)).toEqual([`B@${FRONT}`]);
  });

  it("つながりは、参照からサーバーが作って送る", () => {
    seed();
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    expect(state?.links.length).toBeGreaterThan(0);
  });
});

describe("buildNav の cacheRebuilt(設計 PR #92)", () => {
  it("渡したとおりに返す。既定は偽", () => {
    seed();
    expect(buildNav(db, emptySyncMemory()).cacheRebuilt).toBe(false);
    expect(buildNav(db, emptySyncMemory(), true).cacheRebuilt).toBe(true);
  });

  it("範囲のある state のタスクに、タグとマイルストーンが入る", () => {
    seed();
    const state = buildBoard(db, { project: "案件A" }, emptySyncMemory(), idle);
    expect(state?.tasks[0]).toMatchObject({ tags: [], milestones: [] });
  });
});
