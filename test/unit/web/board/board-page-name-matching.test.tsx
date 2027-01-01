// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NAME_MATCHING_STORAGE_KEY } from "../../../../src/core/name-matching";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import type { HandoffStore } from "../../../../src/web/name-matching-store";
import { showList } from "./support";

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

function task(id: string, over: Partial<BoardTask> = {}): BoardTask {
  return {
    id,
    kind: "issue",
    service: "github",
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    start: "2026-12-20",
    due: "2026-12-28",
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: ["山田 太郎", "zed"],
    assigneeChoices: [
      { displayName: "山田 太郎", spellings: ["yamada", "t-yamada"] },
      { displayName: "zed", spellings: ["zed"] },
    ],
    tags: [],
    milestones: ["v1.2", "別"],
    milestoneChoices: [
      { displayName: "v1.2", spellings: ["v1.2 リリース", "release-1.2"] },
      { displayName: "別", spellings: ["別"] },
    ],
    assigneeTip: null,
    parentId: null,
    ...over,
  };
}

const state: BoardState = {
  projectName: "案件A",
  scope: { kind: "project" },
  tasks: [
    task("1"),
    task("2", {
      assigneeNames: ["山田 太郎"],
      assigneeChoices: [{ displayName: "山田 太郎", spellings: ["yamada", "t-yamada"] }],
      milestones: ["v1.2"],
      milestoneChoices: [{ displayName: "v1.2", spellings: ["v1.2 リリース", "release-1.2"] }],
    }),
  ],
  sources: [
    {
      sourceKey: "github:github.com/o/r",
      sourceLabel: "o/r",
      service: "github",
      fetchedAt: "2026-12-10T00:00:00Z",
      error: null,
    },
  ],
  links: [],
  refresh: { running: false, done: 0, total: 0, generation: 0, finishedAt: null, failed: [] },
};

function fakeStore(failing = false) {
  const data = new Map<string, string>();
  const store: HandoffStore = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (failing) throw new Error("full");
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
  return { store, data };
}

async function mount(opts: { list?: boolean; store?: HandoffStore } = {}) {
  const calls = { state: 0, refresh: 0, status: 0, refetch: 0 };
  const api: BoardApi = {
    nav: () => Promise.reject(new Error("not used")),
    state: () => {
      calls.state += 1;
      return Promise.resolve({ kind: "ok", state });
    },
    refresh: () => {
      calls.refresh += 1;
      return Promise.resolve({ kind: "failed" });
    },
    refetch: () => {
      calls.refetch += 1;
      return Promise.resolve({ kind: "failed" });
    },
    status: () => {
      calls.status += 1;
      return Promise.resolve(null);
    },
  };
  const navigate = vi.fn();
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <BoardPage
        query={{ project: "案件A" }}
        today="2026-12-26"
        api={api}
        nameMatchingStore={opts.store ?? null}
        navigate={navigate}
      />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  if (opts.list === true) await showList(host);
  return { root: host, calls, navigate };
}

const button = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name);
const names = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>(".name-choice")];
const status = (root: HTMLElement) => root.querySelector(".name-matching-status")?.textContent;
async function click(el: HTMLElement | null | undefined) {
  await act(() => {
    el?.click();
  });
}

describe.each([
  ["ガント", false],
  ["一覧", true],
])("課題の画面の名寄せ(%s)", (_view, list) => {
  it("始める前は、名前は選べず、保存とやめるは出ない", async () => {
    const { root } = await mount({ list });
    expect(button(root, "名寄せ")).toBeDefined();
    expect(names(root)).toHaveLength(0);
    expect(button(root, "名寄せを保存")).toBeUndefined();
  });

  it("始めると、名前が選べ、保存は無効。選ぶと有効になり、件数を知らせる。もう一度押すと外れる", async () => {
    const { root } = await mount({ list });
    await click(button(root, "名寄せ"));
    expect(names(root)).toHaveLength(3);
    expect(button(root, "名寄せを保存")?.disabled).toBe(true);
    expect(status(root)).toContain("選んでいる担当者名は0件");

    await click(names(root)[0]);
    expect(names(root).map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "true",
    ]);
    expect(button(root, "名寄せを保存")?.disabled).toBe(false);
    expect(status(root)).toContain("選んでいる担当者名は1件");

    await click(names(root)[0]);
    expect(button(root, "名寄せを保存")?.disabled).toBe(true);
  });

  it("保存すると、選んだ全表記を重複なしで同じタブの一時データに置き、設定へ移る。外へは何も要求しない", async () => {
    const { store, data } = fakeStore();
    const { root, calls, navigate } = await mount({ list, store });
    await click(button(root, "名寄せ"));
    await click(names(root)[0]);
    await click(names(root)[1]);
    // 別の課題に出ている同じ人は、同じ選択として選ばれたままになる
    expect(names(root)[2]?.getAttribute("aria-pressed")).toBe("true");
    await click(button(root, "名寄せを保存"));
    expect(JSON.parse(data.get(NAME_MATCHING_STORAGE_KEY) ?? "null")).toEqual({
      version: 1,
      kind: "assignee",
      spellings: ["yamada", "t-yamada", "zed"],
    });
    expect(navigate).toHaveBeenCalledWith("/settings");
    expect(calls).toEqual({ state: 1, refresh: 0, status: 0, refetch: 0 });
  });

  it("やめると、選択と一時データを捨て、設定へ移らない", async () => {
    const { store, data } = fakeStore();
    const { root, navigate } = await mount({ list, store });
    await click(button(root, "名寄せ"));
    await click(names(root)[0]);
    await click(button(root, "名寄せをやめる"));
    expect(names(root)).toHaveLength(0);
    expect(data.size).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
    await click(button(root, "名寄せ"));
    expect(button(root, "名寄せを保存")?.disabled).toBe(true);
  });

  it("一時データを書けなければ、移らずに知らせる", async () => {
    const { store } = fakeStore(true);
    const { root, navigate } = await mount({ list, store });
    await click(button(root, "名寄せ"));
    await click(names(root)[0]);
    await click(button(root, "名寄せを保存"));
    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelector(".name-matching-note")?.textContent).toContain("渡せませんでした");
    expect(root.querySelector(".name-matching-note")?.textContent).not.toContain("yamada");
  });
});

describe("名寄せ中の選択は、見せ方を変えても保つ", () => {
  it("ガントから一覧へ切り替えても、選んだ名前は選ばれたまま", async () => {
    const { root } = await mount();
    await click(button(root, "名寄せ"));
    await click(names(root)[0]);
    await showList(root);
    expect(names(root)[0]?.getAttribute("aria-pressed")).toBe("true");
  });

  it("バーンダウンでは、名寄せを始める操作を出さない", async () => {
    const { root } = await mount();
    await click(
      [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
        (b) => b.textContent === "バーンダウン",
      ),
    );
    expect(button(root, "名寄せ")).toBeUndefined();
  });
});

describe.each([
  ["ガント", false],
  ["一覧", true],
])("課題の画面のマイルストーンの名寄せ(%s)", (_view, list) => {
  const radio = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLInputElement>("input[type='radio']")].find(
      (r) => r.parentElement?.textContent === label,
    );
  const milestones = (root: HTMLElement) => names(root);

  it("始めると種類は担当者。マイルストーンを選ぶと、担当者の名前のボタンは消え、マイルストーンの名前が選べる。種類を替えると選択を捨てる", async () => {
    const { root } = await mount({ list });
    await click(button(root, "名寄せ"));
    expect(radio(root, "担当者")?.checked).toBe(true);
    await click(names(root)[0]);
    expect(button(root, "名寄せを保存")?.disabled).toBe(false);

    await click(radio(root, "マイルストーン"));
    expect(radio(root, "マイルストーン")?.checked).toBe(true);
    expect(milestones(root).map((b) => b.textContent)).toEqual(["v1.2", "別", "v1.2"]);
    expect(milestones(root).every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
    expect(status(root)).toContain("選んでいるマイルストーン名は0件");
    expect(button(root, "名寄せを保存")?.disabled).toBe(true);
  });

  it("名前が2つ以上にならないと、保存できない。組の名前は、その組の全部の名前として数える", async () => {
    const { root } = await mount({ list });
    await click(button(root, "名寄せ"));
    await click(radio(root, "マイルストーン"));
    // 「別」は名前1つだけ
    await click(milestones(root)[1]);
    expect(button(root, "名寄せを保存")?.disabled).toBe(true);
    await click(milestones(root)[1]);
    // 組の題は、元の名前が2つある
    await click(milestones(root)[0]);
    expect(status(root)).toContain("選んでいるマイルストーン名は1件です(表記 2件)");
    expect(button(root, "名寄せを保存")?.disabled).toBe(false);
  });

  it("保存すると、kind が milestone の一時データに、選んだ名前を重複なしで置き、設定へ移る", async () => {
    const { store, data } = fakeStore();
    const { root, navigate } = await mount({ list, store });
    await click(button(root, "名寄せ"));
    await click(radio(root, "マイルストーン"));
    await click(milestones(root)[0]);
    await click(milestones(root)[1]);
    await click(button(root, "名寄せを保存"));
    expect(JSON.parse(data.get(NAME_MATCHING_STORAGE_KEY) ?? "null")).toEqual({
      version: 1,
      kind: "milestone",
      spellings: ["v1.2 リリース", "release-1.2", "別"],
    });
    expect(navigate).toHaveBeenCalledWith("/settings");
  });

  it("一時データを書けなければ、移らずにマイルストーン名だと知らせる", async () => {
    const { store } = fakeStore(true);
    const { root, navigate } = await mount({ list, store });
    await click(button(root, "名寄せ"));
    await click(radio(root, "マイルストーン"));
    await click(milestones(root)[0]);
    await click(button(root, "名寄せを保存"));
    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelector(".name-matching-note")?.textContent).toContain("マイルストーン名");
  });

  it("やめて始め直すと、種類は担当者に戻る", async () => {
    const { root } = await mount({ list });
    await click(button(root, "名寄せ"));
    await click(radio(root, "マイルストーン"));
    await click(button(root, "名寄せをやめる"));
    await click(button(root, "名寄せ"));
    expect(radio(root, "担当者")?.checked).toBe(true);
  });
});
