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
      services: [
        {
          service: "backlog",
          sources: [{ key: "b:a", label: "A", url: "https://backlog.example/A", failed: true }],
        },
        {
          service: "github",
          sources: [
            { key: "g:one", label: "one", url: "https://github.com/o/one", failed: false },
            { key: "g:two", label: "two", url: "https://github.com/o/two", failed: false },
          ],
        },
      ],
    },
    { name: "案件B", services: [] },
  ],
  missingConnections: [],
  cacheRebuilt: false,
  refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
};

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <NavTree nav={nav} currentProject="案件A" onMove={() => undefined} />,
      host as HTMLElement,
    );
  });
  return host;
}

describe("案件の木", () => {
  it("案件名、統合ガントチャート、PR/MR、サービスを順に出す", async () => {
    const root = await mount();
    expect(root.textContent).toContain("統合ガントチャート");
    expect(root.textContent).toContain("PR/MR");
    expect(
      [...root.querySelectorAll(".project-tree-item")].map((item) =>
        item.textContent.includes("Backlog"),
      ),
    ).toEqual([true, false]);
    expect([...root.querySelectorAll("a")].map((link) => link.textContent)).toContain("one");
    expect(root.querySelector("a[href*='pulls=only']")).not.toBeNull();
    expect(root.querySelector("a[title='https://backlog.example/A']")).not.toBeNull();
    expect(root.querySelector("[aria-label='前回の取得が失敗しました']")).not.toBeNull();
  });

  it("案件の開閉で下の行だけを隠す", async () => {
    const root = await mount();
    const toggle = root.querySelector<HTMLButtonElement>(".project-expand");
    await act(() => toggle?.click());
    expect(root.textContent).not.toContain("統合ガントチャート");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
  });

  it("並び替え操作を呼び出す", async () => {
    const moves: { projectName: string; delta: -1 | 1 }[] = [];
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <NavTree nav={nav} currentProject={undefined} onMove={(move) => moves.push(move)} />,
        host as HTMLElement,
      );
    });
    await act(() => {
      rootButton(host as HTMLElement, "案件Bを上へ")?.click();
    });
    expect(moves).toEqual([{ projectName: "案件B", delta: -1 }]);
  });
});

function rootButton(root: HTMLElement, label: string): HTMLButtonElement | null {
  return (
    [...root.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.getAttribute("aria-label") === label,
    ) ?? null
  );
}
