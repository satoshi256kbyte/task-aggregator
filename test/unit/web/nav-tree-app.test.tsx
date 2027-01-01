// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { NavResponse, SettingsResponse } from "../../../src/core/messages";
import type { BoardApi } from "../../../src/web/board/api";
import type { SettingsApi } from "../../../src/web/settings/api";
import { App } from "../../../src/web/App";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動いて document を探す
afterEach(async () => {
  localStorage.clear();
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

const nav: NavResponse = {
  projects: [
    {
      name: "案件A",
      services: [
        {
          service: "github",
          sources: [{ key: "a", label: "a", url: "https://github.com/a", failed: false }],
        },
      ],
    },
    {
      name: "案件B",
      services: [
        {
          service: "github",
          sources: [{ key: "b", label: "b", url: "https://github.com/b", failed: false }],
        },
      ],
    },
  ],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};

function boardApi(): BoardApi {
  return {
    nav: () => Promise.resolve(nav),
    state: () => Promise.resolve({ kind: "not-found" }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
}

async function mount(extra: { settingsApi?: SettingsApi } = {}) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<App path="/" boardApi={boardApi()} {...extra} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return host;
}

describe("ナビゲーションの開閉と並び替え", () => {
  it("閉じると木を隠し、開閉と全部取り直しを残し、開閉を保存する", async () => {
    const root = await mount();
    const toggle = root.querySelector<HTMLButtonElement>(".nav-toggle");
    await act(() => toggle?.click());
    expect(root.querySelector(".project-list")).toBeNull();
    expect(root.querySelector(".nav-toggle")?.getAttribute("aria-expanded")).toBe("false");
    expect(root.querySelector(".refetch")).not.toBeNull();
    expect(root.querySelector(".layout")?.classList.contains("nav-closed")).toBe(true);
    expect(localStorage.getItem("task-aggregator.nav-open")).toBe("false");
  });

  it("localStorageが読めない値なら開いた状態にする", async () => {
    localStorage.setItem("task-aggregator.nav-open", "壊れた値");
    const root = await mount();
    expect(root.querySelector(".nav-toggle")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("設定を読み、案件の並びだけを保存する", async () => {
    const settings: SettingsResponse = {
      revision: 4,
      projects: [
        { name: "案件A", sources: ["https://github.com/a"] },
        { name: "案件B", sources: ["https://github.com/b"] },
      ],
      credentials: [],
      members: [],
      milestoneGroups: [],
    };
    let saved: SettingsResponse | undefined;
    const settingsApi: SettingsApi = {
      load: () => Promise.resolve(settings),
      save: (revision, document) => {
        saved = { ...document, revision: revision + 1 };
        return Promise.resolve({ kind: "saved" as const, settings: saved });
      },
      presence: () => Promise.resolve(null),
      assignees: () => Promise.resolve(null),
    };
    const root = await mount({ settingsApi });
    await act(() => {
      [...root.querySelectorAll<HTMLButtonElement>("button")]
        .find((button) => button.getAttribute("aria-label") === "案件Bを上へ")
        ?.click();
    });
    await act(() => Promise.resolve());
    expect(saved?.projects.map((project) => project.name)).toEqual(["案件B", "案件A"]);
  });
});
