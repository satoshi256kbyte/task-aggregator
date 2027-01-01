// 検索ボックスの組み合わせ方、キーで札を外す、履歴のテストが使う共通の手順。
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach } from "vitest";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { HistoryEntry } from "../../../../src/core/search-history";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { SEARCH_HISTORY_KEY } from "../../../../src/web/search-history-store";
import { showList } from "./support";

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
  task("2", { assigneeNames: ["山田", "佐藤"], tags: ["ui"] }),
  task("3", { assigneeNames: ["佐藤"], milestones: ["v2"], tags: ["<b>太字</b>"] }),
];

/** 小さな作り物の localStorage */
export function memoryStorage(initial?: string): Storage & { raw: () => string | null } {
  const map = new Map<string, string>();
  if (initial !== undefined) map.set(SEARCH_HISTORY_KEY, initial);
  return {
    get length() {
      return map.size;
    },
    clear: () => {
      map.clear();
    },
    getItem: (k: string) => map.get(k) ?? null,
    key: () => null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    raw: () => map.get(SEARCH_HISTORY_KEY) ?? null,
  };
}

export const entry = (
  match: HistoryEntry["match"],
  ...keywords: { kind: "assignee" | "milestone" | "tag"; value: string }[]
): HistoryEntry => ({ match, keywords });

export async function mount(storage: Storage | null = memoryStorage()): Promise<HTMLElement> {
  const state: BoardState = {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: TASKS,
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
      <BoardPage
        query={{ project: "案件A" }}
        today="2026-12-26"
        api={api}
        historyStorage={storage}
      />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  await showList(host);
  return host;
}

export async function unmount(root: HTMLElement): Promise<void> {
  await act(() => {
    render(null, root);
  });
}

export const box = (root: HTMLElement) => root.querySelector<HTMLInputElement>("[role='combobox']");
export const options = (root: HTMLElement) =>
  [...root.querySelectorAll("[role='listbox'] [role='option']")].map((o) => o.textContent);
export const keywords = (root: HTMLElement) =>
  [...root.querySelectorAll(".keyword-text")].map((k) => k.textContent);
export const listTitles = (root: HTMLElement) =>
  [...root.querySelectorAll("table.task-list tbody tr .task-title")].map((t) => t.textContent);
export const removeButtons = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLButtonElement>(".keyword button"),
];
export const radios = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLElement>("[role='radio']"),
];
export const status = (root: HTMLElement) => root.querySelector(".search-announce")?.textContent;

export async function type(root: HTMLElement, text: string) {
  await act(() => {
    const input = box(root);
    if (input === null) return;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
export async function press(target: Element | null, name: string, init: KeyboardEventInit = {}) {
  await act(() => {
    target?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init }),
    );
  });
}
export async function pick(root: HTMLElement, text: string) {
  await type(root, text);
  await press(box(root), "Enter");
}
export async function focusBox(root: HTMLElement) {
  await act(() => {
    box(root)?.focus();
  });
}
export async function leave(root: HTMLElement) {
  await act(() => {
    box(root)?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
    box(root)?.blur();
  });
}
export async function click(el: Element | null | undefined) {
  await act(() => {
    (el as HTMLElement | null | undefined)?.click();
  });
}
