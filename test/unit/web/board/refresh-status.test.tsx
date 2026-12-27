// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardState, RefreshStatus } from "../../../../src/core/messages";
import type { BoardApi, StartOutcome } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { showList } from "./support";

let host: HTMLElement | undefined;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  if (host !== undefined) render(null, host);
  host?.remove();
  vi.useRealTimers();
});

const idle: RefreshStatus = {
  running: false,
  done: 0,
  total: 0,
  generation: 1,
  finishedAt: null,
  failed: [],
};

function stateOf(title: string, refresh: RefreshStatus = idle): BoardState {
  return {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [
      {
        id: "1",
        kind: "issue",
        service: "github",
        title,
        status: "open",
        closed: false,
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
      },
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
    refresh,
  };
}

interface Fake {
  api: BoardApi;
  states: BoardState[];
  statuses: RefreshStatus[];
  stateCalls: () => number;
  start: StartOutcome;
}

function fake(initial: BoardState): Fake {
  let calls = 0;
  const f: Fake = {
    states: [initial],
    statuses: [],
    stateCalls: () => calls,
    start: { kind: "started", status: { ...idle, running: true, total: 2 } },
    api: {
      nav: () => Promise.resolve({ projects: [], missingConnections: [], cacheRebuilt: false }),
      state: () => {
        calls += 1;
        const next = f.states.length > 1 ? f.states.shift() : f.states[0];
        return Promise.resolve({ kind: "ok", state: next ?? initial });
      },
      refresh: () => Promise.resolve(f.start),
      refetch: () => Promise.resolve(f.start),
      status: () => Promise.resolve(f.statuses.shift() ?? null),
    },
  };
  return f;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mount(f: Fake) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <BoardPage query={{ project: "案件A" }} today="2026-12-26" api={f.api} pollMs={2000} />,
      host as HTMLElement,
    );
  });
  await flush();
  await showList(host);
  return host;
}

async function tick() {
  await act(async () => {
    vi.advanceTimersByTime(2000);
    await Promise.resolve();
  });
  await flush();
}

const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent === text);

describe("裏の更新の画面(refresh-project-tasks/refresh-in-background など)", () => {
  it("更新を押すと、処理中の印と終わった取得元の数が出て、更新ボタンは止まり、一覧は前のまま見られる", async () => {
    const f = fake(stateOf("前の題名"));
    const root = await mount(f);
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    expect(root.querySelector(".refreshing")?.textContent).toBe("更新中 0/2");
    expect(button(root, "更新")?.disabled).toBe(true);
    expect(root.textContent).toContain("前の題名");
    f.statuses.push({ ...idle, running: true, done: 1, total: 2 });
    await tick();
    expect(root.querySelector(".refreshing")?.textContent).toBe("更新中 1/2");
  });

  it("終わって generation が増えていれば、描き直すかを確かめ、描き直すと新しい内容が出る。日付の範囲は残る", async () => {
    const f = fake(stateOf("前の題名"));
    const root = await mount(f);
    const next = root.querySelector<HTMLButtonElement>(".date-range button");
    await act(() => {
      next?.click();
    });
    const before = [...root.querySelectorAll<HTMLInputElement>(".date-range input")].map(
      (i) => i.value,
    );
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    f.statuses.push({
      ...idle,
      generation: 2,
      done: 2,
      total: 2,
      failed: [{ sourceKey: "github:github.com/o/r", kind: "auth" }],
    });
    await tick();
    expect(root.querySelector(".redraw")?.textContent).toContain(
      "新しい内容があります。描き直しますか",
    );
    expect(root.querySelector(".redraw")?.textContent).toContain("o/r: ");
    expect(root.textContent).toContain("前の題名");
    f.states.push(stateOf("新しい題名", { ...idle, generation: 2 }));
    f.states.shift();
    await act(() => {
      button(root, "描き直す")?.click();
    });
    await flush();
    expect(root.textContent).toContain("新しい題名");
    expect(root.querySelector(".redraw")).toBeNull();
    expect(
      [...root.querySelectorAll<HTMLInputElement>(".date-range input")].map((i) => i.value),
    ).toEqual(before);
  });

  it("課題が変わらなければ確かめず、状態だけを読み直し、問い合わせを止める", async () => {
    const f = fake(stateOf("前の題名"));
    const root = await mount(f);
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    f.statuses.push({ ...idle, done: 2, total: 2 });
    await tick();
    expect(root.querySelector(".redraw")).toBeNull();
    expect(f.stateCalls()).toBe(2);
    const statusSpy = vi.spyOn(f.api, "status");
    await tick();
    await tick();
    expect(statusSpy).not.toHaveBeenCalled();
  });

  it("あとでを選ぶと、前の内容のまま、上の帯に描き直すが残る", async () => {
    const f = fake(stateOf("前の題名"));
    const root = await mount(f);
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    f.statuses.push({ ...idle, generation: 5 });
    await tick();
    await act(() => {
      button(root, "あとで")?.click();
    });
    expect(root.querySelector(".redraw")).toBeNull();
    expect(root.querySelector(".redraw-later button")?.textContent).toBe("描き直す");
    expect(root.textContent).toContain("前の題名");
  });

  it("開いたときに更新中なら、問い合わせを始める(ほかのタブの更新)", async () => {
    const f = fake(stateOf("前の題名", { ...idle, running: true, total: 3 }));
    const root = await mount(f);
    expect(root.querySelector(".refreshing")?.textContent).toBe("更新中 0/3");
    f.statuses.push({ ...idle, running: true, done: 2, total: 3 });
    await tick();
    expect(root.querySelector(".refreshing")?.textContent).toBe("更新中 2/3");
  });

  it("ほかのタブの更新中で断られたら、その様子を問い合わせる", async () => {
    const f = fake(stateOf("前の題名"));
    f.start = { kind: "busy" };
    const root = await mount(f);
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    expect(button(root, "更新")?.disabled).toBe(true);
    f.statuses.push({ ...idle, generation: 3 });
    await tick();
    expect(root.querySelector(".redraw")).not.toBeNull();
  });

  it("全部の案件を取り直すは、確かめずに裏で始め、更新と同じく処理中の印を出す", async () => {
    const f = fake(stateOf("前の題名"));
    const refetch = vi.spyOn(f.api, "refetch");
    const refresh = vi.spyOn(f.api, "refresh");
    const root = await mount(f);
    await act(() => {
      button(root, "全部の案件を取り直す")?.click();
    });
    await flush();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
    expect(root.querySelector(".refreshing")?.textContent).toBe("更新中 0/2");
    expect(button(root, "全部の案件を取り直す")?.disabled).toBe(true);
    expect(button(root, "更新")?.disabled).toBe(true);
  });

  it("描き直しで、まとめた先の取得元が変わっても、同じ id の課題は選ばれたまま(選択は id で持つ)", async () => {
    const f = fake(stateOf("前の題名"));
    const root = await mount(f);
    const box = () =>
      root.querySelector<HTMLInputElement>("input[aria-label='「前の題名」を選ぶ']");
    await act(() => {
      box()?.click();
    });
    expect(box()?.checked).toBe(true);
    await act(() => {
      button(root, "更新")?.click();
    });
    await flush();
    f.statuses.push({ ...idle, generation: 2 });
    await tick();
    const moved = stateOf("前の題名", { ...idle, generation: 2 });
    const first = moved.tasks[0];
    if (first !== undefined) moved.tasks[0] = { ...first, sourceKey: "github:github.com/o/other" };
    f.states.push(moved);
    f.states.shift();
    await act(() => {
      button(root, "描き直す")?.click();
    });
    await flush();
    expect(box()?.checked).toBe(true);
  });
});
