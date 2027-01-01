// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type {
  ApiProject,
  NavResponse,
  SettingsDocument,
  SettingsResponse,
} from "../../../src/core/messages";
import { applyTreeEdit } from "../../../src/core/tree-edit";
import type { BoardApi } from "../../../src/web/board/api";
import type { SaveOutcome, SettingsApi } from "../../../src/web/settings/api";
import { App } from "../../../src/web/App";

let host: HTMLElement | undefined;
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

/** 設定を持つ偽のサーバー。木は、設定から作る */
function fake(initial: ApiProject[]) {
  const state = {
    revision: 1,
    projects: initial.map((p, i) => ({ id: i + 1, ...p })),
    saves: [] as SettingsDocument[],
    /** 次の保存を断らせる */
    next: null as SaveOutcome | null,
    failLoad: false,
  };
  const settings: SettingsApi = {
    load: () =>
      state.failLoad
        ? Promise.reject(new Error("load"))
        : Promise.resolve({
            revision: state.revision,
            projects: structuredClone(state.projects),
            credentials: [],
            members: [],
            milestoneGroups: [],
          } satisfies SettingsResponse),
    save: (revision, document) => {
      state.saves.push(document);
      if (state.next !== null) {
        const out = state.next;
        state.next = null;
        return Promise.resolve(out);
      }
      if (revision !== state.revision) {
        return Promise.resolve({ kind: "conflict", revision: state.revision });
      }
      state.revision += 1;
      state.projects = document.projects.map((p, i) => ({ ...p, id: p.id ?? 100 + i }));
      return Promise.resolve({
        kind: "saved",
        settings: { revision: state.revision, ...document },
      });
    },
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve(null),
  };
  const nav = (): NavResponse => ({
    projects: state.projects.map((project) => ({
      name: project.name,
      savedSearches:
        project.name === "案件A"
          ? [{ id: 1, name: "重要だけ", match: "any" as const, keywords: [] }]
          : [],
      services: [
        {
          service: "github" as const,
          sources: project.sources.map((source, position) => {
            const url = typeof source === "string" ? source : source.url;
            return {
              key: url,
              label: url.replace("https://github.com/", ""),
              url,
              failed: false,
              position,
            };
          }),
        },
      ],
    })),
    missingConnections: [],
    cacheRebuilt: false,
    refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
  });
  const board: BoardApi = {
    nav: () => Promise.resolve(nav()),
    state: () => Promise.resolve({ kind: "not-found" }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
  return { state, settings, board };
}

async function mount(api: ReturnType<typeof fake>, search = "") {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <App path="/" search={search} boardApi={api.board} settingsApi={api.settings} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  // 案件の行を、全部開く
  await act(() => {
    host?.querySelectorAll<HTMLButtonElement>("button.project-expand").forEach((b) => {
      if (b.getAttribute("aria-expanded") === "false") b.click();
    });
  });
  return host;
}

const A: ApiProject = {
  name: "案件A",
  sources: ["https://github.com/org/a1", "https://github.com/org/a2"],
};
const B: ApiProject = { name: "案件B", sources: ["https://github.com/org/b"] };

const button = (root: HTMLElement, label: string) =>
  root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const click = async (el: Element | null | undefined) => {
  await act(() => {
    (el as HTMLElement).click();
  });
  await act(() => Promise.resolve());
  await act(() => Promise.resolve());
};
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const input = (field: string) =>
  dialog()?.querySelector<HTMLInputElement>(`input[data-field="${field}"]`) as HTMLInputElement;
const type = async (field: string, value: string) => {
  await act(() => {
    const el = input(field);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const submit = async () => {
  await act(() => {
    dialog()?.querySelector("form")?.requestSubmit();
  });
  await act(() => Promise.resolve());
  await act(() => Promise.resolve());
  await act(() => new Promise((r) => setTimeout(r, 5)));
};
const byText = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text);

describe("案件の木から案件と取得元を編集する", () => {
  it("案件がない木にも「+ 案件を足す」がある。足すと、最後に開いて出て、名前の行へフォーカスが移る", async () => {
    const api = fake([]);
    const root = await mount(api);
    expect(root.textContent).toContain("案件がまだありません");
    await click(button(root, "案件を足す"));
    expect(dialog()?.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(input("name"));
    await type("name", "新案件");
    await type("url", "https://github.com/org/new");
    await submit();
    expect(dialog()).toBeNull();
    expect(api.state.projects.map((p) => p.name)).toEqual(["新案件"]);
    expect(root.textContent).toContain("+ 取得元を足す");
    expect(root.querySelector('[role="status"]')?.textContent).toContain("新案件");
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(document.activeElement?.textContent).toBe("新案件");
  });

  it("案件の名前とキーを直す。取得元と保存した検索条件の id は保たれ、キーの注意を出す", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Aを編集"));
    expect(dialog()?.textContent).toContain("キーを変えると");
    expect(input("name").value).toBe("案件A");
    await type("name", "案件A改");
    await type("key", "KA");
    await submit();
    expect(api.state.projects[0]).toMatchObject({
      id: 1,
      name: "案件A改",
      key: "KA",
      sources: A.sources,
    });
    expect(api.state.saves[0]?.projects.map((p) => p.id)).toEqual([1, 2]);
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("案件A改を編集");
  });

  it("取得元を足す、直す", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Bに取得元を足す"));
    await type("url", "https://github.com/org/b2");
    await submit();
    expect(api.state.projects[1]?.sources).toEqual([
      "https://github.com/org/b",
      "https://github.com/org/b2",
    ]);

    await click(button(root, "org/b2を編集"));
    expect(input("url").value).toBe("https://github.com/org/b2");
    await type("url", "https://github.com/org/b3");
    await submit();
    expect(api.state.projects[1]?.sources[1]).toBe("https://github.com/org/b3");
  });

  it("案件の最後の1つの取得元には「×」を出さない", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    expect(button(root, "org/bを消す(案件B)")).toBeNull();
    expect(button(root, "org/bを編集")).not.toBeNull();
    expect(button(root, "org/a1を消す(案件A)")).not.toBeNull();
  });

  it("取得元を消す確認は「やめる」に最初のフォーカスがあり、「消す」で外れる", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "org/a1を消す(案件A)"));
    expect(document.activeElement?.textContent).toBe("やめる");
    expect(dialog()?.textContent).toContain("元のサービスの課題");
    await click(byText(dialog() as HTMLElement, "消す"));
    expect(api.state.projects[0]?.sources).toEqual(["https://github.com/org/a2"]);
    expect(dialog()).toBeNull();
    expect(root.querySelector('[role="status"]')).not.toBeNull();
  });

  it("案件を消す確認に、取得元と保存した検索条件が出る。「やめる」と Escape では何も呼ばず、押した「×」へ戻る", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    const trigger = button(root, "案件Aを消す");
    await click(trigger);
    const text = dialog()?.textContent ?? "";
    expect(text).toContain("取得元 2件");
    expect(text).toContain("保存した検索条件 1件");
    expect(text).toContain("重要だけ");
    expect(text).toContain("元に戻せません");
    await click(byText(dialog() as HTMLElement, "やめる"));
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await click(trigger);
    await act(() => {
      dialog()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(api.state.saves).toEqual([]);
  });

  it("案件を消すと、次の案件の名前の行へフォーカスが移り、Tab は入力の画面の中で循環する", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Aを消す"));
    const cancel = byText(dialog() as HTMLElement, "やめる") as HTMLButtonElement;
    const confirm = byText(dialog() as HTMLElement, "消す") as HTMLButtonElement;
    confirm.focus();
    await act(() => {
      confirm.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }),
      );
    });
    expect(document.activeElement).toBe(cancel);
    await click(confirm);
    expect(api.state.projects.map((p) => p.name)).toEqual(["案件B"]);
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(document.activeElement?.textContent).toBe("案件B");
  });

  it("検査で断られると、入力の画面を閉じず、入れた内容と、項目の横の理由を残す", async () => {
    const api = fake([A]);
    const root = await mount(api);
    await click(button(root, "案件を足す"));
    await type("name", "案件A");
    await type("url", "https://github.com/org/x");
    api.state.next = {
      kind: "invalid",
      errors: [
        { path: "projects[1].name", code: "name-duplicate" },
        { path: "projects[1]", code: "shape" },
      ],
    };
    await submit();
    expect(dialog()).not.toBeNull();
    expect(input("name").value).toBe("案件A");
    expect(input("name").getAttribute("aria-invalid")).toBe("true");
    const described = document.getElementById(input("name").getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe("名前が重なっています");
    expect(dialog()?.querySelector("p.tree-dialog-error")?.textContent).toBe(
      "形が正しくありません",
    );
    expect(document.activeElement).toBe(input("name"));
  });

  it("保存が失敗しても、入力の画面と内容を残す", async () => {
    const api = fake([A]);
    const root = await mount(api);
    await click(button(root, "案件Aを編集"));
    api.state.next = { kind: "failed" };
    await submit();
    expect(dialog()?.textContent).toContain("保存できませんでした");
    expect(input("name").value).toBe("案件A");
  });

  it("開いている間に外で設定が変わると、保存せず、木を読み直し、内容を残す。もう一度保存できる", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Bを編集"));
    await type("name", "案件B改");
    api.state.revision += 1;
    api.state.projects = api.state.projects.map((p) =>
      p.name === "案件A" ? { ...p, name: "外で直した" } : p,
    );
    await submit();
    expect(api.state.saves).toEqual([]);
    expect(dialog()?.textContent).toContain("設定が外で変わりました");
    expect(input("name").value).toBe("案件B改");
    expect(root.textContent).toContain("外で直した");
    await submit();
    expect(api.state.projects.map((p) => p.name)).toEqual(["外で直した", "案件B改"]);
  });

  it("保存の途中で revision が食い違う(409)ときも、同じ扱い", async () => {
    const api = fake([A]);
    const root = await mount(api);
    await click(button(root, "案件Aを編集"));
    api.state.next = { kind: "conflict", revision: 9 };
    await submit();
    expect(dialog()?.textContent).toContain("設定が外で変わりました");
  });

  it("消す確認の途中で外で設定が変わると、消さずに閉じて伝える", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Bを消す"));
    api.state.revision += 1;
    await click(byText(dialog() as HTMLElement, "消す"));
    expect(dialog()).toBeNull();
    expect(api.state.projects.map((p) => p.name)).toEqual(["案件A", "案件B"]);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("設定が外で変わりました");
  });

  it("対象が外で消えていたら、もうないことを伝え、入力の画面を閉じる", async () => {
    const api = fake([A, B]);
    const root = await mount(api);
    await click(button(root, "案件Bを編集"));
    api.state.projects = api.state.projects.filter((p) => p.name !== "案件B");
    api.state.revision += 1;
    await submit();
    expect(dialog()).toBeNull();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("案件がもうありません");
  });

  it("開くときに設定を読めなければ、伝えるだけで開かない", async () => {
    const api = fake([A]);
    const root = await mount(api);
    api.state.failLoad = true;
    await click(button(root, "案件Aを編集"));
    expect(dialog()).toBeNull();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("設定を読めません");
  });

  it("いま見ている案件を消すと、課題の画面が読み直され、案件がないことを伝える", async () => {
    const api = fake([A, B]);
    const root = await mount(api, "?project=%E6%A1%88%E4%BB%B6B");
    await click(button(root, "案件Bを消す"));
    await click(byText(dialog() as HTMLElement, "消す"));
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(root.querySelector("main")?.textContent).toContain("案件か取得元が見つかりません");
  });

  it("保存の前に、最後の1つの取得元の削除を断る(外で取得元が減っていたとき)", () => {
    const result = applyTreeEdit([{ id: 1, name: "X", sources: ["https://github.com/o/r"] }], {
      kind: "delete-source",
      project: "X",
      position: 0,
    });
    expect(result.kind).toBe("last-source");
  });
});
