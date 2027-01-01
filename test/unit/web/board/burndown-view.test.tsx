// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardState, BoardTask, SourceStatus } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { BurndownView } from "../../../../src/web/board/BurndownView";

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
    start: "2026-12-01",
    due: "2026-12-10",
    closedAt: null,
    updatedAt: "2026-12-03T00:00:00Z",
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

async function mount(tasks: BoardTask[], today = "2026-12-05") {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<BurndownView tasks={tasks} today={today} />, host as HTMLElement);
  });
  return host;
}

const label = (root: HTMLElement) =>
  root.querySelector("svg.burndown-chart")?.getAttribute("aria-label") ?? "";

describe("バーンダウンチャート(docs/画面構成.md「バーンダウンチャート」)", () => {
  it("実際の残りの実線と理想の線を出し、凡例に文字で名前を出す", async () => {
    const root = await mount([
      task("1", { closed: true, status: "closed", closedAt: "2026-12-03T00:00:00Z" }),
      task("2"),
    ]);
    expect(label(root)).toBe(
      "バーンダウンチャート。期間 2026-12-01 から 2026-12-10、総件数 2 件、今日の残り 1 件",
    );
    expect(root.querySelector("polyline.burndown-actual")).not.toBeNull();
    expect(root.querySelector("polyline.burndown-ideal")).not.toBeNull();
    expect([...root.querySelectorAll(".burndown-legend li")].map((li) => li.textContent)).toEqual([
      "実際の残り",
      "理想",
    ]);
    // 縦軸は件数、横軸は日付
    expect([...root.querySelectorAll(".burndown-label")].map((t) => t.textContent)).toEqual([
      "2",
      "0",
      "2026-12-01",
      "2026-12-10",
    ]);
  });

  it("実線は今日までにする", async () => {
    const root = await mount([task("1")], "2026-12-03");
    const points = root.querySelector("polyline.burndown-actual")?.getAttribute("points") ?? "";
    // 12/1〜12/3 の3点
    expect(points.split(" ")).toHaveLength(3);
  });

  it("実線が1点だけのときは、点を打つ", async () => {
    const root = await mount([task("1")], "2026-12-01");
    expect(root.querySelector("circle.burndown-dot")).not.toBeNull();
  });

  it("完了日をみなした課題があれば、その件数を出す", async () => {
    const root = await mount([task("1", { closed: true, status: "closed", closedAt: null })]);
    expect(root.querySelector(".burndown-note")?.textContent).toBe(
      "完了日が取れないため、最後に更新された日に完了したとみなした課題: 1件",
    );
  });

  it("みなした課題がなければ、その文を出さない", async () => {
    const root = await mount([task("1")]);
    expect(root.querySelector(".burndown-note")).toBeNull();
  });

  it("期間が決まらないときは、チャートの代わりに理由を出す", async () => {
    const none = await mount([]);
    expect(none.querySelector(".burndown-none")?.textContent).toBe("課題がありません");
    expect(none.querySelector("svg")).toBeNull();
    await act(() => {
      render(null, none);
    });
    none.remove();

    const noDue = await mount([task("1", { start: null, due: null })]);
    expect(noDue.querySelector(".burndown-none")?.textContent).toBe(
      "期限のある課題がないため、期間が決まりません",
    );
    await act(() => {
      render(null, noDue);
    });
    noDue.remove();

    const long = await mount([task("1", { start: "2000-01-01", due: "2026-12-10" })]);
    expect(long.querySelector(".burndown-none")?.textContent).toBe(
      "期間が3,660日を超えるため、チャートを出しません",
    );
  });

  it("PR と MR は数えない", async () => {
    const root = await mount([task("1"), task("2", { kind: "pull_request", status: "open" })]);
    expect(label(root)).toContain("総件数 1 件");
  });
});

describe("サービスの印と日付の範囲(課題の画面)", () => {
  const source = (key: string, service: SourceStatus["service"]): SourceStatus => ({
    sourceKey: key,
    sourceLabel: key,
    service,
    fetchedAt: "2026-12-10T00:00:00Z",
    error: null,
  });
  const backlog = { service: "backlog" as const, sourceKey: "backlog:b", sourceLabel: "b" };
  const state: BoardState = {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [
      task("g1", { due: "2026-12-20", start: "2026-12-15" }),
      task("b1", { ...backlog, due: "2026-12-22", start: "2026-12-15" }),
      // 日付の範囲(今日の14日前から28日後)の外。バーンダウンは日付の範囲で変わらないので数える
      task("b2", {
        ...backlog,
        due: "2026-10-01",
        start: "2026-09-20",
        closed: true,
        status: "完了",
      }),
      task("p1", { kind: "pull_request", status: "open", due: null, start: null }),
    ],
    sources: [source("github:github.com/o/r", "github"), source("backlog:b", "backlog")],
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
  const button = (root: HTMLElement, name: string) =>
    [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name);
  const click = async (element: HTMLElement | undefined) => {
    await act(() => {
      element?.click();
    });
  };

  async function mountBoard() {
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

  it("サービスの印を外すと、ガントの行と「ほかの PR と MR」の件数から、そのサービスの分が消える", async () => {
    const root = await mountBoard();
    const names = () =>
      [...root.querySelectorAll(".gantt-row .gantt-name")].map((n) => n.textContent);
    expect(names().sort()).toEqual(["題名 b1", "題名 g1"]);
    expect(root.querySelector(".branch-unlinked-note")?.textContent).toContain("(1件)");

    await click(button(root, "GitHub"));
    expect(names()).toEqual(["題名 b1"]);
    expect(root.querySelector(".branch-unlinked-note")).toBeNull();
  });

  it("バーンダウンは、サービスの印で見えている課題だけを数え、日付の範囲では変わらない", async () => {
    const root = await mountBoard();
    await click(button(root, "バーンダウン"));
    const total = () =>
      /総件数 (\d+) 件/.exec(
        root.querySelector("svg.burndown-chart")?.getAttribute("aria-label") ?? "",
      )?.[1];
    expect(total()).toBe("3");

    await click(button(root, "GitHub"));
    expect(total()).toBe("2");

    await click(button(root, "次へ"));
    expect(total()).toBe("2");
  });
});
