// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NavResponse, SettingsResponse } from "../../../src/core/messages";
import { App } from "../../../src/web/App";
import type { BoardApi } from "../../../src/web/board/api";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動いて document を探す
afterEach(async () => {
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

const emptyNav: NavResponse = {
  projects: [],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};
const navApi = (nav: () => Promise<NavResponse>): BoardApi => ({
  nav,
  state: () => Promise.resolve({ kind: "not-found" }),
  refresh: () => Promise.resolve({ kind: "failed" }),
  refetch: () => Promise.resolve({ kind: "failed" }),
  status: () => Promise.resolve(null),
});

async function mount(path: string, api: BoardApi, extra: Record<string, unknown> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<App path={path} boardApi={api} today="2026-12-26" {...extra} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return host;
}

describe("画面の枠", () => {
  it("左にナビゲーションがあり、案件がないことを伝える文が出る", async () => {
    const root = await mount(
      "/",
      navApi(() => Promise.resolve(emptyNav)),
    );
    expect(root.querySelector("nav[aria-label='案件の一覧']")).not.toBeNull();
    expect(root.querySelector("nav")?.textContent).toContain("案件がまだありません。");
    expect(root.querySelector("main")?.textContent).toContain("案件を選ぶと、課題がここに出ます。");
  });

  it("知らない経路では「見つかりません」が出て、ナビゲーションは残る", async () => {
    const root = await mount(
      "/nothing",
      navApi(() => Promise.resolve(emptyNav)),
    );
    expect(root.querySelector("main")?.textContent).toContain("見つかりません");
    expect(root.querySelector("nav")).not.toBeNull();
  });

  it("案件の一覧を読めなければ、その旨を出す", async () => {
    const root = await mount(
      "/",
      navApi(() => Promise.reject(new Error("x"))),
    );
    expect(root.querySelector("nav [role='alert']")?.textContent).toContain(
      "案件の一覧を読めませんでした",
    );
  });
});

describe("ナビゲーションの木(docs/画面構成.md「ナビゲーション」)", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const nav: NavResponse = {
    projects: [
      {
        name: evil,
        services: [
          {
            service: "github",
            sources: [
              {
                key: "github:github.com/o/r",
                label: "o/r",
                url: "https://github.com/o/r",
                failed: true,
              },
            ],
          },
          {
            service: "gitlab",
            sources: [
              {
                key: "gitlab:gl.example/g/p",
                label: "g/p(gl.example)",
                url: "https://gl.example/g/p",
                failed: false,
              },
            ],
          },
        ],
      },
    ],
    missingConnections: ["空の案件"],
    cacheRebuilt: false,
    refetch: { api: { backlog: 0, github: 1, gitlab: 1 }, csv: 0 },
  };

  it("案件、サービス、取得元を並べ、それぞれ範囲のクエリへのリンクにする。名前は文字として入れる", async () => {
    const root = await mount(
      "/",
      navApi(() => Promise.resolve(nav)),
      { search: `?project=${encodeURIComponent(evil)}` },
    );
    const links = [...root.querySelectorAll("nav .project-list a")].map((a) => {
      const params = new URL(a.getAttribute("href") ?? "", "http://127.0.0.1").searchParams;
      return [a.textContent, params.get("project"), params.get("service"), params.get("source")];
    });
    expect(links).toEqual([
      [evil, evil, null, null],
      ["統合ガントチャート", evil, null, null],
      ["PR/MR", evil, null, null],
      ["GitHub", evil, "github", null],
      ["GitLab", evil, "gitlab", null],
    ]);
    expect(root.querySelector("img")).toBeNull();
  });

  it("取得元のツールチップは URL で、前回失敗した取得元に印を付ける", async () => {
    const root = await mount(
      "/",
      navApi(() => Promise.resolve(nav)),
      { search: `?project=${encodeURIComponent(evil)}` },
    );
    const service = [...root.querySelectorAll("nav .project-list a")].find(
      (a) => a.textContent === "GitHub",
    );
    expect(service?.getAttribute("title")).toBe("https://github.com/o/r");
    expect(root.querySelectorAll("nav [aria-label='前回の取得が失敗しました']")).toHaveLength(1);
  });

  it("全件取り直しは案件の木の外にあり、対象を確認してから始める", async () => {
    const api = navApi(() =>
      Promise.resolve({ ...nav, refetch: { api: { backlog: 1, github: 2, gitlab: 0 }, csv: 1 } }),
    );
    const refetch = vi.spyOn(api, "refetch");
    const root = await mount("/", api);
    const trigger = root.querySelector<HTMLButtonElement>("nav .refetch");
    expect(trigger).not.toBeNull();
    expect(trigger?.closest(".project-list")).toBeNull();
    await act(() => {
      trigger?.click();
    });
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.textContent).toContain("GitHub API: 2件");
    expect(dialog?.textContent).toContain("Backlog CSV: 1件");
    expect(dialog?.textContent).toContain("置いてあるファイルを読み直すだけ");
    expect(root.querySelector("main .refetch")).toBeNull();
    expect(document.activeElement?.textContent).toBe("やめる");
    await act(() => {
      dialog?.querySelector<HTMLButtonElement>("button")?.click();
    });
    expect(refetch).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });

  it("取得元のない案件の名前を伝える", async () => {
    const root = await mount(
      "/",
      navApi(() => Promise.resolve(nav)),
    );
    expect(root.querySelector("nav [role='status']")?.textContent).toContain("空の案件");
  });
});

describe("設定の画面への経路", () => {
  it("ナビゲーションに設定へのリンクがあり、/settings では設定の画面が出る。保存するとナビゲーションを読み直す", async () => {
    const empty: SettingsResponse = {
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    };
    let navCalls = 0;
    const api = {
      load: () => Promise.resolve(empty),
      save: () => Promise.resolve({ kind: "failed" as const }),
      presence: () => Promise.resolve(null),
      assignees: () => Promise.resolve({ people: [] }),
    };
    const root = await mount(
      "/settings",
      navApi(() => {
        navCalls += 1;
        return Promise.resolve(emptyNav);
      }),
      { settingsApi: api },
    );
    expect(root.querySelector("nav a[href='/settings']")?.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(root.querySelector("main h2")?.textContent).toBe("設定");
    expect(navCalls).toBe(1);
  });
});

describe("名寄せの受け渡し(Spec 025)", () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("同じタブに置かれた表記を、/settings の担当者の対応表の新しい行に入れる", async () => {
    window.sessionStorage.setItem(
      "task-multi-tracker:name-matching",
      JSON.stringify({ version: 1, kind: "assignee", spellings: ["yamada"] }),
    );
    const empty: SettingsResponse = {
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    };
    const api = {
      load: () => Promise.resolve(empty),
      save: () => Promise.resolve({ kind: "failed" as const }),
      presence: () => Promise.resolve(null),
      assignees: () => Promise.resolve({ people: [] }),
    };
    const root = await mount(
      "/settings",
      navApi(() => Promise.resolve(emptyNav)),
      { settingsApi: api },
    );
    expect(root.querySelector<HTMLInputElement>("input.member-account")?.value).toBe("yamada");
    expect(window.sessionStorage.length).toBe(0);
  });
});

describe("控えの作り直しの知らせ(docs/画面構成.md、設計 PR #92)", () => {
  const notice = "保存した内容の形が変わりました。全部取り直してください";

  it("控えを作り直した起動では、課題の画面の上の帯の上に知らせを出す", async () => {
    const api: BoardApi = {
      ...navApi(() => Promise.resolve({ ...emptyNav, cacheRebuilt: true })),
      state: () =>
        Promise.resolve({
          kind: "ok",
          state: {
            projectName: "案件A",
            scope: { kind: "project" },
            tasks: [],
            sources: [],
            links: [],
            refresh: {
              running: false,
              done: 0,
              total: 0,
              generation: 0,
              finishedAt: null,
              failed: [],
            },
          },
        }),
    };
    const root = await mount("/", api, { search: "?project=%E6%A1%88%E4%BB%B6A" });
    const shown = root.querySelector("main .cache-rebuilt");
    expect(shown?.textContent).toBe(notice);
    expect(shown?.getAttribute("role")).toBe("status");
    // 上の帯(課題の画面)より前に出す
    const bar = root.querySelector("main .board-bar");
    expect(bar).not.toBeNull();
    expect(shown !== null && bar !== null && (shown.compareDocumentPosition(bar) & 4) === 4).toBe(
      true,
    );
  });

  it("作り直していない起動と、設定の画面では出さない", async () => {
    const plain = await mount(
      "/",
      navApi(() => Promise.resolve(emptyNav)),
    );
    expect(plain.textContent).not.toContain(notice);
    await act(() => {
      render(null, plain);
    });
    plain.remove();

    const settings = await mount(
      "/settings",
      navApi(() => Promise.resolve({ ...emptyNav, cacheRebuilt: true })),
      {
        settingsApi: {
          load: () =>
            Promise.resolve({
              revision: 0,
              projects: [],
              credentials: [],
              members: [],
              milestoneGroups: [],
            }),
          save: () => Promise.resolve({ kind: "failed" as const }),
          presence: () => Promise.resolve(null),
          assignees: () => Promise.resolve({ people: [] }),
        },
      },
    );
    expect(settings.textContent).not.toContain(notice);
  });
});
