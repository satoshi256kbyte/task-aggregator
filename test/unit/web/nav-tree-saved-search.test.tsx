// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { NavResponse } from "../../../src/core/messages";
import { NavTree } from "../../../src/web/NavTree";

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

const nav: NavResponse = {
  projects: [
    {
      name: "案件A",
      services: [],
      savedSearches: [
        {
          id: 3,
          name: "今週",
          match: "by-kind" as const,
          keywords: [{ kind: "tag", value: "重要" }],
        },
      ],
    },
  ],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};

describe("保存した検索の木", () => {
  it("名前のリンクと削除ボタンを文字として出す", async () => {
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <NavTree nav={nav} currentProject="案件A" onMove={() => undefined} />,
        host as HTMLElement,
      );
    });
    expect(
      host.querySelector("a[href='/?project=%E6%A1%88%E4%BB%B6A&savedSearch=3']")?.textContent,
    ).toBe("今週");
    expect(host.querySelector("button[aria-label='保存した検索「今週」を消す']")).not.toBeNull();
  });
});
