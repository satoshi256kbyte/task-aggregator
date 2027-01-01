// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { NavResponse } from "../../../src/core/messages";
import type { BoardApi } from "../../../src/web/board/api";
import { App } from "../../../src/web/App";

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

const savedSearch = {
  id: 3,
  name: "今週",
  match: "by-kind" as const,
  keywords: [{ kind: "tag" as const, value: "重要" }],
};

const nav: NavResponse = {
  projects: [
    {
      name: "案件A",
      services: [],
      savedSearches: [savedSearch],
    },
  ],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};

function api(): BoardApi {
  return {
    nav: () => Promise.resolve(nav),
    state: () => Promise.resolve({ kind: "not-found" }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
    deleteSearch: () => Promise.resolve({ kind: "deleted", saved: savedSearch }),
    saveSearch: () => Promise.resolve({ kind: "saved", saved: savedSearch }),
  };
}

describe("保存した検索の削除と復元", () => {
  it("削除後に元に戻す通知を出す", async () => {
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <App path="/" search="?project=%E6%A1%88%E4%BB%B6A" boardApi={api()} />,
        host as HTMLElement,
      );
    });
    await act(() => Promise.resolve());
    await act(() => {
      host?.querySelector<HTMLButtonElement>("[aria-label='保存した検索「今週」を消す']")?.click();
    });
    await act(() => Promise.resolve());
    expect(host.textContent).toContain("元に戻す");
  });
});
