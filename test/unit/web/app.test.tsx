// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsResponse } from "../../../src/core/messages";
import { App } from "../../../src/web/App";

let host: HTMLElement | undefined;
afterEach(() => {
  if (host !== undefined) render(null, host);
  host?.remove();
});

const empty: SettingsResponse = { revision: 0, projects: [], credentials: [], members: [] };

async function mount(
  path: string,
  fetchSettings: () => Promise<SettingsResponse>,
): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<App path={path} fetchSettings={fetchSettings} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return host;
}

describe("画面の枠", () => {
  it("左にナビゲーションがあり、案件がないことを伝える文が出る", async () => {
    const root = await mount("/", () => Promise.resolve(empty));
    expect(root.querySelector("nav[aria-label='案件の一覧']")).not.toBeNull();
    expect(root.querySelector("nav")?.textContent).toContain("案件がまだありません。");
    expect(root.querySelector("main")?.textContent).toContain("案件を選ぶと、課題がここに出ます。");
  });

  it("案件があれば、名前を文字として並べる。HTML として解釈しない", async () => {
    const evil = "<img src=x onerror=alert(1)>";
    const root = await mount("/", () =>
      Promise.resolve({
        ...empty,
        projects: [{ name: evil, sources: ["https://github.com/o/r"] }],
      }),
    );
    const items = [...root.querySelectorAll("nav .project-list li")].map((li) => li.textContent);
    expect(items).toEqual([evil]);
    expect(root.querySelector("img")).toBeNull();
  });

  it("知らない経路では「見つかりません」が出て、ナビゲーションは残る", async () => {
    const root = await mount("/nothing", () => Promise.resolve(empty));
    expect(root.querySelector("main")?.textContent).toContain("見つかりません");
    expect(root.querySelector("nav")).not.toBeNull();
  });

  it("設定を読めなければ、その旨を出す", async () => {
    const root = await mount("/", () => Promise.reject(new Error("x")));
    expect(root.querySelector("nav [role='alert']")?.textContent).toContain(
      "設定を読めませんでした",
    );
  });
});

describe("設定の画面への経路", () => {
  it("ナビゲーションに設定へのリンクがあり、/settings では設定の画面が出る", async () => {
    host = document.createElement("div");
    document.body.append(host);
    const api = {
      load: () => Promise.resolve(empty),
      save: () => Promise.resolve({ kind: "failed" as const }),
      presence: () => Promise.resolve(null),
    };
    await act(() => {
      render(
        <App path="/settings" fetchSettings={() => Promise.resolve(empty)} settingsApi={api} />,
        host as HTMLElement,
      );
    });
    await act(() => Promise.resolve());
    const root = host;
    expect(root.querySelector("nav a[href='/settings']")?.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(root.querySelector("main h2")?.textContent).toBe("設定");
  });
});
