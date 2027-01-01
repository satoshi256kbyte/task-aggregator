// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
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
    parentId: null,
    start: "2026-12-20",
    due: "2026-12-28",
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    ...over,
  };
}

const TASKS = [
  task("1", { assigneeNames: ["山田"], tags: ["bug"], milestones: ["v1"] }),
  task("2", { assigneeNames: ["山田", "佐藤"], tags: ["Bug", "ui"] }),
  task("3", { assigneeNames: ["佐藤"], milestones: ["v2"], tags: ["<b>太字</b>"] }),
];

async function mount(tasks: BoardTask[] = TASKS) {
  const state: BoardState = {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks,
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
  const api: BoardApi = {
    nav: () =>
      Promise.resolve({
        projects: [],
        missingConnections: [],
        cacheRebuilt: false,
        refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
      }),
    state: () => Promise.resolve({ kind: "ok", state }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <BoardPage query={{ project: "案件A" }} today="2026-12-26" api={api} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  return host;
}

const box = (root: HTMLElement) => root.querySelector<HTMLInputElement>("[role='combobox']");
const options = (root: HTMLElement) =>
  [...root.querySelectorAll("[role='listbox'] [role='option']")].map((o) => o.textContent);
const keywords = (root: HTMLElement) =>
  [...root.querySelectorAll(".keyword")].map((k) => k.querySelector(".keyword-text")?.textContent);
const listTitles = (root: HTMLElement) =>
  [...root.querySelectorAll("table.task-list tbody tr .task-title")].map((t) => t.textContent);
const ganttTitles = (root: HTMLElement) =>
  [...root.querySelectorAll(".gantt-row .gantt-name")].map((t) => t.textContent);

async function type(root: HTMLElement, text: string) {
  await act(() => {
    const input = box(root);
    if (input === null) return;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function key(root: HTMLElement, name: string) {
  await act(() => {
    box(root)?.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}
async function pick(root: HTMLElement, text: string) {
  await type(root, text);
  await key(root, "Enter");
}

describe("検索ボックス(docs/画面構成.md「検索ボックス」)", () => {
  it("combobox と listbox で、入れた文字を含む値を種類つきで、重なりを除いて出す。大文字と小文字は区別しない", async () => {
    const root = await mount();
    const input = box(root);
    expect(input?.getAttribute("aria-expanded")).toBe("false");
    await type(root, "B");
    expect(input?.getAttribute("aria-expanded")).toBe("true");
    expect(input?.getAttribute("aria-controls")).toBe(root.querySelector("[role='listbox']")?.id);
    // タグは件数の多い順、同じなら辞書順。「bug」と「Bug」は別の値
    expect(options(root)).toEqual(["タグ: <b>太字</b>", "タグ: Bug", "タグ: bug"]);
  });

  it("矢印キーで候補を選び、Enter で確定するとキーワードの札になり、文字は空に戻る", async () => {
    const root = await mount();
    await type(root, "田");
    expect(options(root)).toEqual(["担当者: 山田"]);
    await type(root, "v");
    expect(options(root)).toEqual(["マイルストーン: v1", "マイルストーン: v2"]);
    const active = () =>
      root.querySelector(`#${box(root)?.getAttribute("aria-activedescendant") ?? "none"}`)
        ?.textContent;
    expect(active()).toBe("マイルストーン: v1");
    await key(root, "ArrowDown");
    expect(active()).toBe("マイルストーン: v2");
    await key(root, "ArrowUp");
    await key(root, "ArrowDown");
    await key(root, "Enter");
    expect(keywords(root)).toEqual(["マイルストーン: v2"]);
    expect(box(root)?.value).toBe("");
    expect(root.querySelector("[role='listbox']")).toBeNull();
  });

  it("候補がないときの Enter は何もせず、候補がないことを伝える", async () => {
    const root = await mount();
    await type(root, "ない文字");
    expect(options(root)).toEqual([]);
    expect(root.querySelector(".search-none")?.textContent).toBe("候補はありません");
    await key(root, "Enter");
    expect(keywords(root)).toEqual([]);
    expect(box(root)?.value).toBe("ない文字");
  });

  it("候補は押しても選べる", async () => {
    const root = await mount();
    await type(root, "佐");
    await act(() => {
      root
        .querySelector<HTMLElement>("[role='option']")
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(keywords(root)).toEqual(["担当者: 佐藤"]);
  });

  it("札の外すボタンには読み上げの名前があり、押すと外れる", async () => {
    const root = await mount();
    await pick(root, "山田");
    const remove = root.querySelector<HTMLButtonElement>(".keyword button");
    expect(remove?.getAttribute("aria-label")).toBe("キーワード「担当者: 山田」を外す");
    await act(() => {
      remove?.click();
    });
    expect(keywords(root)).toEqual([]);
  });

  it("候補と札の文字は HTML として解釈しない", async () => {
    const root = await mount();
    await type(root, "太字");
    expect(root.querySelector("[role='option'] b")).toBeNull();
    await key(root, "Enter");
    expect(root.querySelector(".keyword b")).toBeNull();
    expect(keywords(root)).toEqual(["タグ: <b>太字</b>"]);
  });
});

describe("キーワードで絞る", () => {
  it("違う種類はすべてに、同じ種類はどれかに当てはまるものを出す", async () => {
    const root = await mount();
    await showList(root);
    await pick(root, "山田");
    expect(listTitles(root)).toEqual(["題名 1", "題名 2"]);
    await pick(root, "ui");
    expect(listTitles(root)).toEqual(["題名 2"]);
    await pick(root, "v1");
    expect(listTitles(root)).toEqual([]);
  });

  it("同じ種類のキーワードは、どれかに当てはまればよい。値は大文字と小文字を区別しない", async () => {
    const root = await mount();
    await showList(root);
    await type(root, "bug");
    await key(root, "ArrowDown");
    await key(root, "Enter");
    expect(keywords(root)).toEqual(["タグ: bug"]);
    expect(listTitles(root)).toEqual(["題名 1", "題名 2"]);
  });

  it("当てはまるものがないときは、キーワードを外すよう伝える", async () => {
    const root = await mount();
    await pick(root, "山田");
    await pick(root, "v2");
    expect(root.querySelector(".empty")?.textContent).toBe(
      "キーワードに当てはまる課題はありません。キーワードの札を外してください。",
    );
  });

  it("どの見せ方でも効く。バーンダウンは絞った課題だけで数える", async () => {
    const root = await mount();
    await pick(root, "佐藤");
    expect(ganttTitles(root)).toEqual(["題名 2", "題名 3"]);
    await showList(root);
    expect(listTitles(root)).toEqual(["題名 2", "題名 3"]);
    const burndown = [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
      (b) => b.textContent === "バーンダウン",
    );
    await act(() => {
      burndown?.click();
    });
    expect(root.querySelector("svg.burndown-chart")?.getAttribute("aria-label")).toContain(
      "総件数 2 件",
    );
  });
});

describe("マイルストーンの組の題(match-milestones/filter-by-group)", () => {
  const GROUPED = [
    task("1", {
      milestones: ["v1.2"],
      milestoneChoices: [{ displayName: "v1.2", spellings: ["v1.2 リリース", "release-1.2"] }],
    }),
    task("2", {
      milestones: ["v1.2", "別"],
      milestoneChoices: [
        { displayName: "v1.2", spellings: ["v1.2 リリース", "release-1.2"] },
        { displayName: "別", spellings: ["別"] },
      ],
    }),
  ];

  it("候補と札に、組の題を出し、ポインターを合わせると元の名前が見える。組でない名前には付けない", async () => {
    const root = await mount(GROUPED);
    await type(root, "v1");
    expect(options(root)).toEqual(["マイルストーン: v1.2"]);
    expect(root.querySelector("[role='option']")?.getAttribute("title")).toBe(
      "v1.2 リリース、release-1.2",
    );
    await key(root, "Enter");
    expect(keywords(root)).toEqual(["マイルストーン: v1.2"]);
    expect(root.querySelector(".keyword-text")?.getAttribute("title")).toBe(
      "v1.2 リリース、release-1.2",
    );
    await type(root, "別");
    expect(root.querySelector("[role='option']")?.hasAttribute("title")).toBe(false);
  });

  it("組に入った元の名前は、候補に出ない", async () => {
    const root = await mount(GROUPED);
    await type(root, "release");
    expect(options(root)).toEqual([]);
  });

  it("組の題を選ぶと、組に入ったどのマイルストーンの課題も並ぶ", async () => {
    const root = await mount(GROUPED);
    await showList(root);
    await pick(root, "v1.2");
    expect(listTitles(root)).toEqual(["題名 1", "題名 2"]);
  });
});
