// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import type { Clipboard } from "../../../../src/web/board/BoardPage";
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
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    openUrl: `https://github.com/o/r/issues/${id}`,
    ...over,
  };
}

function withoutLink(t: BoardTask): BoardTask {
  const copy = { ...t };
  delete copy.openUrl;
  return copy;
}

const state: BoardState = {
  projectName: "案件A",
  scope: { kind: "project" },
  tasks: [
    task("1", { title: "[重要] a\\b" }),
    task("2", { service: "backlog", sourceKey: "backlog:b/P", sourceLabel: "P" }),
    withoutLink(task("3")),
  ],
  sources: [
    {
      sourceKey: "github:github.com/o/r",
      sourceLabel: "o/r",
      service: "github",
      fetchedAt: "2026-12-10T00:00:00Z",
      error: null,
    },
    {
      sourceKey: "backlog:b/P",
      sourceLabel: "P",
      service: "backlog",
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

async function mount(clipboard: Clipboard | null) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <BoardPage query={{ project: "案件A" }} today="2026-12-26" api={api} clipboard={clipboard} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  await showList(host);
  return host;
}

function recorder() {
  const written: string[] = [];
  return {
    written,
    clipboard: {
      writeText: (text: string) => {
        written.push(text);
        return Promise.resolve();
      },
    },
  };
}

const click = async (element: Element | null | undefined) => {
  await act(async () => {
    (element as HTMLElement | null | undefined)?.click();
    // 書き込みの Promise の失敗は、いくつかあとの microtask で届く
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
};
const byLabel = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll("[aria-label]")].find(
    (el) => el.getAttribute("aria-label") === label,
  ) ?? null;
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent.startsWith(text));
const note = (root: HTMLElement) => root.querySelector(".copy-note")?.textContent;

describe("課題のリンクのコピー(docs/機能-課題のリンクのコピー.md)", () => {
  it("行のコピーで、[題名](URL) の1行を書き、知らせを出す", async () => {
    const { written, clipboard } = recorder();
    const root = await mount(clipboard);
    await click(byLabel(root, "「[重要] a\\b」のリンクをコピー"));
    expect(written).toEqual(["[\\[重要\\] a\\\\b](https://github.com/o/r/issues/1)"]);
    expect(note(root)).toBe("リンクをコピーしました");
    expect(root.querySelector(".copy-note")?.getAttribute("role")).toBe("status");
  });

  it("openUrl のない行には、リンクのコピーを出さない", async () => {
    const root = await mount(recorder().clipboard);
    expect(root.querySelectorAll("button.copy-link")).toHaveLength(2);
    expect(byLabel(root, "「題名 3」のリンクをコピー")).toBeNull();
  });

  it("選んだ課題を、一覧の順の - [題名](URL) でまとめて書き、リンクのない課題は飛ばして数える", async () => {
    const { written, clipboard } = recorder();
    const root = await mount(clipboard);
    expect(button(root, "選んだ課題のリンクをコピー")?.disabled).toBe(true);
    await click(byLabel(root, "「題名 3」を選ぶ"));
    await click(byLabel(root, "「題名 2」を選ぶ"));
    await click(button(root, "選んだ課題のリンクをコピー"));
    expect(written).toEqual(["- [題名 2](https://github.com/o/r/issues/2)"]);
    expect(note(root)).toBe("1件のリンクをコピーしました。リンクのない 1件は入れていません");
  });

  it("見えている課題をすべて選び、もう一度押すと、すべて外れる", async () => {
    const root = await mount(recorder().clipboard);
    await click(byLabel(root, "見えている課題をすべて選ぶ"));
    expect(button(root, "選んだ課題のリンクをコピー")?.textContent).toBe(
      "選んだ課題のリンクをコピー(3件)",
    );
    await click(byLabel(root, "見えている課題をすべて選ぶ"));
    expect(button(root, "選んだ課題のリンクをコピー")?.textContent).toBe(
      "選んだ課題のリンクをコピー(0件)",
    );
  });

  it("サービスの印で見えなくなった課題は、選択から外れ、もう一度見えても選ばれていない", async () => {
    const { written, clipboard } = recorder();
    const root = await mount(clipboard);
    await click(byLabel(root, "見えている課題をすべて選ぶ"));
    await click(button(root, "Backlog"));
    expect(button(root, "選んだ課題のリンクをコピー")?.textContent).toBe(
      "選んだ課題のリンクをコピー(2件)",
    );
    await click(button(root, "Backlog"));
    expect((byLabel(root, "「題名 2」を選ぶ") as HTMLInputElement | null)?.checked).toBe(false);
    await click(button(root, "選んだ課題のリンクをコピー"));
    expect(written).toEqual(["- [\\[重要\\] a\\\\b](https://github.com/o/r/issues/1)"]);
  });

  it("クリップボードがないときと、書き込みが断られたときは、できなかったことを知らせ、選択は残す", async () => {
    const none = await mount(null);
    await click(byLabel(none, "「題名 2」のリンクをコピー"));
    expect(note(none)).toContain("コピーできませんでした");
    await act(() => {
      render(null, none);
    });
    none.remove();

    const root = await mount({ writeText: () => Promise.reject(new Error("denied")) });
    await click(byLabel(root, "「題名 2」を選ぶ"));
    await click(button(root, "選んだ課題のリンクをコピー"));
    expect(note(root)).toContain("コピーできませんでした");
    expect((byLabel(root, "「題名 2」を選ぶ") as HTMLInputElement | null)?.checked).toBe(true);
  });

  it("リンクのある課題を1つも選んでいなければ、書かずに伝える", async () => {
    const { written, clipboard } = recorder();
    const root = await mount(clipboard);
    await click(byLabel(root, "「題名 3」を選ぶ"));
    await click(button(root, "選んだ課題のリンクをコピー"));
    expect(written).toEqual([]);
    expect(note(root)).toContain("コピーしませんでした");
  });
});
