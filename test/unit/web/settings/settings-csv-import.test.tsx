// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsResponse } from "../../../../src/core/messages";
import { CSV_IMPORT_STORAGE_KEY } from "../../../../src/core/csv-import-handoff";
import type { HandoffStore } from "../../../../src/web/name-matching-store";
import type { SettingsApi } from "../../../../src/web/settings/api";
import { SettingsPage } from "../../../../src/web/settings/SettingsPage";

let host: HTMLElement | undefined;
afterEach(async () => {
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

const initial: SettingsResponse = {
  revision: 1,
  projects: [{ name: "既存", sources: ["https://github.com/org/repo"] }],
  credentials: [],
  members: [],
  milestoneGroups: [],
};

function memoryStore(raw?: string) {
  const data = new Map<string, string>();
  if (raw !== undefined) data.set(CSV_IMPORT_STORAGE_KEY, raw);
  const store: HandoffStore = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
  return { store, data };
}

async function mount(store: HandoffStore | null, csvWaiting = 0) {
  const api: SettingsApi = {
    load: () => Promise.resolve(initial),
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve({ people: [] }),
    save: () => Promise.resolve({ kind: "failed" }),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <SettingsPage
        api={api}
        nameMatchingStore={null}
        csvImportStore={store}
        csvWaiting={csvWaiting}
      />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  return host;
}

const handoff = (key: unknown) => JSON.stringify({ version: 1, kind: "csv-import", key });

describe("CSV の取り込みからの案件の追加", () => {
  it("URL のひな形を入れた新しい案件の行を足し、一時データは1回で消える。保存はしない", async () => {
    const { store, data } = memoryStore(handoff("ABC"));
    const root = await mount(store);
    const urls = [...root.querySelectorAll<HTMLInputElement>("input.source-url")].map(
      (input) => input.value,
    );
    expect(urls).toEqual(["https://github.com/org/repo", "https://<スペース>/projects/ABC"]);
    expect(root.querySelectorAll<HTMLInputElement>("input.project-name")[1]?.value).toBe("");
    expect(root.querySelector("#banner")?.textContent).toContain("新しい行を入れました");
    expect(root.querySelector("#banner")?.textContent).not.toContain("ABC");
    expect(root.querySelector("#dirty")?.textContent).toBe("保存していない変更があります");
    expect(data.has(CSV_IMPORT_STORAGE_KEY)).toBe(false);
  });

  it("形の違う一時データは使わず、消して伝える", async () => {
    const { store, data } = memoryStore(handoff("a/b"));
    const root = await mount(store);
    expect(root.querySelectorAll("input.project-name")).toHaveLength(1);
    expect(root.querySelector("#banner")?.textContent).toContain("読めませんでした");
    expect(data.has(CSV_IMPORT_STORAGE_KEY)).toBe(false);
  });

  it("一時データがなければ何もしない。選択待ちがあれば、取り込みへ戻るリンクを出す", async () => {
    const none = await mount(memoryStore().store);
    expect(none.querySelectorAll("input.project-name")).toHaveLength(1);
    expect(none.querySelector(".csv-back")).toBeNull();
    await act(() => {
      render(null, none);
    });
    none.remove();
    const root = await mount(null, 2);
    expect(root.querySelector("a.csv-back")?.getAttribute("href")).toBe("/csv-import");
  });
});
