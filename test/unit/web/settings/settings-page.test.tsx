// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SettingsDocument, SettingsResponse } from "../../../../src/core/messages";
import type { SaveOutcome, SettingsApi } from "../../../../src/web/settings/api";
import { SettingsPage } from "../../../../src/web/settings/SettingsPage";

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

const empty: SettingsResponse = {
  revision: 0,
  projects: [],
  credentials: [],
  members: [],
  milestoneGroups: [],
};

function fakeApi(
  initial: SettingsResponse,
  outcome?: (revision: number, s: SettingsDocument) => SaveOutcome,
) {
  const saves: { revision: number; settings: SettingsDocument }[] = [];
  const api: SettingsApi = {
    load: () => Promise.resolve(initial),
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve({ people: [] }),
    save: (revision, settings) => {
      saves.push({ revision, settings });
      return Promise.resolve(
        outcome?.(revision, settings) ?? {
          kind: "saved",
          settings: { revision: revision + 1, ...settings },
        },
      );
    },
  };
  return { api, saves };
}

async function mount(
  api: SettingsApi,
  onSaved?: (s: SettingsResponse) => void,
): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <SettingsPage api={api} {...(onSaved === undefined ? {} : { onSaved })} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  return host;
}

async function type(input: HTMLInputElement, value: string): Promise<void> {
  await act(() => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(element: Element | null): Promise<void> {
  await act(async () => {
    (element as HTMLElement).click();
    await Promise.resolve();
  });
  await act(() => Promise.resolve());
}

const q = (root: HTMLElement, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`not found: ${selector}`);
  return found;
};
const input = (root: HTMLElement, selector: string): HTMLInputElement => {
  const found = root.querySelector<HTMLInputElement>(selector);
  if (found === null) throw new Error(`not found: ${selector}`);
  return found;
};

describe("設定の画面", () => {
  it("4つのタブがあり、tab と tabpanel が結び付く。最初は案件", async () => {
    const root = await mount(fakeApi(empty).api);
    const tabs = [...root.querySelectorAll("[role='tab']")];
    expect(tabs.map((t) => t.textContent)).toEqual([
      "案件",
      "トークンの割り当て",
      "担当者の対応表",
      "マイルストーンの組",
    ]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(q(root, "[role='tabpanel']").getAttribute("aria-labelledby")).toBe("tab-projects");
    expect(root.textContent).toContain("案件がまだありません。");
  });

  it("案件を足して名前、キー、URL を入れると、保存していない変更の印が出て、保存すると消える", async () => {
    const onSaved = vi.fn();
    const { api, saves } = fakeApi(empty);
    const root = await mount(api, onSaved);
    await click(q(root, "#add-project"));
    await type(input(root, "input.project-name"), "新しい案件");
    await type(input(root, "input.project-key"), "NEW");
    await type(input(root, "input.source-url"), "https://github.com/org/repo");
    expect(q(root, "#dirty").textContent).toBe("保存していない変更があります");

    await click(q(root, "#save"));
    expect(saves).toEqual([
      {
        revision: 0,
        settings: {
          projects: [{ name: "新しい案件", key: "NEW", sources: ["https://github.com/org/repo"] }],
          credentials: [],
          members: [],
          milestoneGroups: [],
        },
      },
    ]);
    expect(q(root, "#banner").textContent).toBe("保存しました");
    expect(q(root, "#dirty").textContent).toBe("");
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ revision: 1 }));
  });

  it("読み込んだ取得元の startField、dueField、csv を、そのまま保存し直す", async () => {
    const initial: SettingsResponse = {
      ...empty,
      projects: [
        {
          name: "A",
          sources: [
            { url: "https://github.com/orgs/o/projects/1", startField: "開始", dueField: "期限" },
            { url: "https://x.backlog.com/projects/P", csv: "/csv/p.csv" },
          ],
        },
      ],
    };
    const { api, saves } = fakeApi(initial);
    const root = await mount(api);
    expect(input(root, "input.source-csv:last-of-type").value).toBe("");
    await click(q(root, "#save"));
    expect(saves[0]?.settings.projects).toEqual(initial.projects);
  });

  it("上下に動かす、取得元を足す、案件を消す", async () => {
    const initial: SettingsResponse = {
      ...empty,
      projects: [
        { name: "A", sources: ["https://github.com/o/a"] },
        { name: "B", sources: ["https://github.com/o/b"] },
      ],
    };
    const root = await mount(fakeApi(initial).api);
    const names = () =>
      [...root.querySelectorAll<HTMLInputElement>("input.project-name")].map((i) => i.value);
    await click(root.querySelector("[aria-label='案件 1 を下へ']"));
    expect(names()).toEqual(["B", "A"]);
    expect(root.querySelector<HTMLButtonElement>("[aria-label='案件 1 を上へ']")?.disabled).toBe(
      true,
    );
    await click(root.querySelector("[aria-label='案件 1 に取得元を足す']"));
    expect(root.querySelectorAll(".project-row:first-child .source-row")).toHaveLength(2);
    await click(root.querySelector("[aria-label='案件 2 を消す']"));
    expect(names()).toEqual(["B"]);
  });

  it("保存で間違いがあれば、入れた内容を残し、その旨を出す", async () => {
    const { api } = fakeApi(empty, () => ({
      kind: "invalid",
      errors: [{ path: "projects[0].name", code: "name-length" }],
    }));
    const root = await mount(api);
    await click(q(root, "#add-project"));
    await click(q(root, "#save"));
    expect(q(root, "#banner").textContent).toContain("保存できませんでした");
    expect(root.querySelectorAll(".project-row")).toHaveLength(1);
  });

  it("名前は文字として入る。HTML として解釈しない", async () => {
    const evil = "<img src=x onerror=alert(1)>";
    const root = await mount(
      fakeApi({ ...empty, projects: [{ name: evil, sources: ["https://github.com/o/r"] }] }).api,
    );
    expect(input(root, "input.project-name").value).toBe(evil);
    expect(root.querySelector("img")).toBeNull();
  });
});
