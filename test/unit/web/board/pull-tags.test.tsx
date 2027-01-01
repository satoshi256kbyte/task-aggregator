// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { FILLED_TAG_COLORS } from "../../../../src/core/contrast";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { GanttView } from "../../../../src/web/board/GanttView";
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
    ...over,
  };
}

const pull = (id: string, over: Partial<BoardTask> = {}) =>
  task(id, {
    kind: "pull_request",
    title: `PR ${id}`,
    review: { approval: "none", ci: null, conflict: false },
    ...over,
  });

function stateOf(tasks: BoardTask[]): BoardState {
  return {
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
}

async function mountList(tasks: BoardTask[]) {
  const api: BoardApi = {
    nav: () =>
      Promise.resolve({
        projects: [],
        missingConnections: [],
        cacheRebuilt: false,
        refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
      }),
    state: () => Promise.resolve({ kind: "ok", state: stateOf(tasks) }),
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
  await showList(host);
  return host;
}

const rowTags = (root: HTMLElement) =>
  [...root.querySelectorAll("table.task-list tbody tr")].map((tr) =>
    [...tr.querySelectorAll(".tag")].map((t) => t.textContent),
  );
const rowTitles = (root: HTMLElement) =>
  [...root.querySelectorAll("table.task-list tbody tr td:nth-child(3) .task-title")].map(
    (t) => t.textContent,
  );
const filterButton = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll<HTMLButtonElement>(".tag-filter button")].find(
    (b) => b.querySelector(".tag-name")?.textContent === label,
  );
const click = async (element: HTMLElement | undefined) => {
  await act(() => {
    element?.click();
  });
};

describe("一覧の札(docs/画面構成.md「課題の画面」)", () => {
  it("開いている PR に、下書き、承認、CI、競合の札を、この順に出す", async () => {
    const root = await mountList([
      pull("1", {
        status: "draft",
        review: { approval: "approved", ci: "failure", conflict: true },
      }),
    ]);
    expect(rowTags(root)).toEqual([["下書き", "承認済み", "CI ✗", "競合"]]);
  });

  it("状態を読めなかったものは、承認、CI、競合の代わりに「不明」を出す", async () => {
    const root = await mountList([pull("1", { review: null })]);
    expect(rowTags(root)).toEqual([["不明"]]);
    expect(root.querySelector(".tag")?.className).toContain("tag-dashed");
  });

  it("課題と、マージ済みと閉じたものには札を出さない。マージ済みは状態の列で分かる", async () => {
    const root = await mountList([
      task("1"),
      pull("2", { closed: true, status: "merged" }),
      pull("3", { closed: true, status: "closed" }),
    ]);
    expect(rowTags(root)).toEqual([[], [], []]);
    const status = [...root.querySelectorAll("table.task-list tbody tr td:nth-child(5)")].map(
      (td) => td.textContent,
    );
    expect(status).toEqual(["open", "マージ済み", "closed"]);
  });

  it("知らない PR の状態は「不明」と出す", async () => {
    const root = await mountList([pull("1", { status: "<b>何か</b>" })]);
    expect(root.querySelector("table.task-list tbody tr td:nth-child(5)")?.textContent).toBe(
      "不明",
    );
  });

  it("塗りの札は、問題のある札を強くする。札の箱は折り返せる", async () => {
    const root = await mountList([
      pull("1", { review: { approval: "changes_requested", ci: "success", conflict: false } }),
    ]);
    const tags = [...root.querySelectorAll(".tag")];
    expect(tags[0]?.className).toBe("tag tag-changes_requested tag-fill tag-problem");
    expect(tags[1]?.className).toBe("tag tag-ci_success tag-fill");
    expect(root.querySelector(".tags")).not.toBeNull();
  });
});

describe("札で絞る、並べる(一覧だけ)", () => {
  const tasks = [
    task("1", { due: "2026-12-20" }),
    pull("2", { review: { approval: "approved", ci: "success", conflict: false } }),
    pull("3", { review: { approval: "none", ci: "failure", conflict: false } }),
    pull("4", { closed: true, status: "merged" }),
  ];

  it("札の種類ごとに、見えているものの数を出す。0件の札も選べる", async () => {
    const root = await mountList(tasks);
    const buttons = [...root.querySelectorAll(".tag-filter button")];
    expect(buttons.map((b) => b.querySelector(".tag-name")?.textContent)).toEqual([
      "下書き",
      "承認済み",
      "要修正",
      "未承認",
      "不明",
      "CI ✓",
      "CI ✗",
      "CI …",
      "競合",
    ]);
    expect(filterButton(root, "承認済み")?.querySelector(".tag-count")?.textContent).toBe("1");
    expect(filterButton(root, "競合")?.querySelector(".tag-count")?.textContent).toBe("0");
    expect(filterButton(root, "競合")?.disabled).toBe(false);
    expect(filterButton(root, "競合")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("選んだ札のどれかを持つ PR だけを出し、課題と完了したものは隠す。数は変えない。押し直すと戻る", async () => {
    const root = await mountList(tasks);
    await click(filterButton(root, "承認済み"));
    expect(filterButton(root, "承認済み")?.getAttribute("aria-pressed")).toBe("true");
    expect(rowTitles(root)).toEqual(["PR 2"]);
    await click(filterButton(root, "CI ✗"));
    expect(rowTitles(root)).toEqual(["PR 2", "PR 3"]);
    expect(filterButton(root, "未承認")?.querySelector(".tag-count")?.textContent).toBe("1");

    await click(filterButton(root, "承認済み"));
    await click(filterButton(root, "CI ✗"));
    expect(rowTitles(root)).toEqual(["題名 1", "PR 2", "PR 3", "PR 4"]);
  });

  it("状態の見出しを押すと、困っている札から並べる", async () => {
    const root = await mountList(tasks);
    const status = [...root.querySelectorAll<HTMLButtonElement>("thead th button")].find((button) =>
      button.textContent.startsWith("状態"),
    );
    await act(() => status?.click());
    expect(status?.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
    expect(rowTitles(root)).toEqual(["PR 3", "PR 2", "題名 1", "PR 4"]);
  });

  it("ガントを見ているときは、札で絞る操作と並びを出さない", async () => {
    const root = await mountList(tasks);
    const gantt = [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
      (b) => b.textContent === "ガント",
    );
    await click(gantt);
    expect(root.querySelector(".tag-controls")).toBeNull();
  });
});

describe("ガントの枝の行の札", () => {
  it("札の順の上から2つまでと「+n」を出し、全部は title と aria-label で分かる", async () => {
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <GanttView
          tasks={[
            task("1"),
            pull("2", {
              status: "draft",
              review: { approval: "changes_requested", ci: "running", conflict: true },
            }),
          ]}
          links={[{ issueId: "1", branchId: "2", strength: "body" }]}
          range={{ start: "2026-12-01", end: "2026-12-10" }}
          today="2026-12-06"
          showLine
          onShowLineChange={() => undefined}
        />,
        host as HTMLElement,
      );
    });
    const badges = host.querySelector(".gantt-branch .branch-badges");
    expect([...(badges?.querySelectorAll(".tag") ?? [])].map((t) => t.textContent)).toEqual([
      "競合",
      "要修正",
      "+2",
    ]);
    expect(badges?.getAttribute("title")).toBe("競合、要修正、CI …、下書き");
    expect(badges?.getAttribute("aria-label")).toBe("競合、要修正、CI …、下書き");
  });
});

describe("札の色(src/core/contrast.ts が正本)", () => {
  it("画面の CSS の塗りの札は、contrast.ts と同じ色を使う", () => {
    const css = readFileSync(join(process.cwd(), "src/web/styles.css"), "utf8");
    for (const [tag, colors] of Object.entries(FILLED_TAG_COLORS)) {
      const rule = new RegExp(`\\.tag-fill\\.tag-${tag}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
      expect(rule, tag).toContain(`background: ${colors.fill};`);
      expect(rule, tag).toContain(`color: ${colors.text};`);
    }
  });
});
