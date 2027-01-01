// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { Link } from "../../../../src/core/links";
import type { BoardState, BoardTask } from "../../../../src/core/messages";
import type { BoardApi } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { GanttView } from "../../../../src/web/board/GanttView";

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
  task(id, { kind: "pull_request", title: `PR ${id}`, ...over });

// 10日の範囲。1日は 10%
const RANGE = { start: "2026-12-01", end: "2026-12-10" };
const TODAY = "2026-12-06";

async function mount(
  tasks: BoardTask[],
  links: Link[] = [],
  {
    showLine = true,
    range = RANGE,
    today = TODAY,
    hideChildren = false,
  }: { showLine?: boolean; range?: typeof RANGE; today?: string; hideChildren?: boolean } = {},
) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <GanttView
        tasks={tasks}
        links={links}
        range={range}
        today={today}
        showLine={showLine}
        onShowLineChange={() => undefined}
        hideChildren={hideChildren}
      />,
      host as HTMLElement,
    );
  });
  return host;
}

const rows = (root: HTMLElement) =>
  [...root.querySelectorAll(".gantt-row, .gantt-branch")].map((row) => ({
    branch: row.classList.contains("gantt-branch"),
    title: row.querySelector(".gantt-name")?.textContent,
  }));

const bar = (root: HTMLElement, title: string) => {
  const row = [...root.querySelectorAll(".gantt-row")].find(
    (r) => r.querySelector(".gantt-name")?.textContent === title,
  );
  return row?.querySelector<HTMLElement>(".gantt-bar, .gantt-due-only") ?? null;
};

describe("ガントチャート(docs/画面構成.md「ガント」)", () => {
  it("横軸は日付の範囲の日で、範囲の外へはみ出す棒は端で切る", async () => {
    const root = await mount([
      task("1", { start: "2026-12-03", due: "2026-12-04" }),
      task("2", { start: "2026-11-20", due: "2026-12-02" }),
    ]);
    expect(root.querySelector(".gantt-range")?.textContent).toBe("2026-12-01 〜 2026-12-10");
    const first = bar(root, "題名 1");
    expect(first?.className).toBe("gantt-bar github");
    expect(first?.style.left).toBe("20%");
    expect(first?.style.width).toBe("20%");
    const clipped = bar(root, "題名 2");
    expect(clipped?.style.left).toBe("0%");
    expect(clipped?.style.width).toBe("20%");
  });

  it("始まる日がない課題は、期限だけの印にする。日付のない課題は、棒なしの行にする", async () => {
    const root = await mount([task("1", { due: "2026-12-05" }), task("2")]);
    expect(bar(root, "題名 1")?.className).toBe("gantt-due-only github");
    expect(rows(root).map((r) => r.title)).toEqual(["題名 1", "題名 2"]);
    expect(bar(root, "題名 2")).toBeNull();
  });

  it("つながった完了していない PR と MR を、課題の下に字下げした枝で、id の昇順に出す。複数の課題の下にも出す", async () => {
    const root = await mount(
      [
        task("1", { due: "2026-12-05" }),
        task("2", { due: "2026-12-08" }),
        pull("p9"),
        pull("p3"),
        pull("p5", { closed: true, status: "merged" }),
      ],
      [
        { issueId: "1", branchId: "p9", strength: "body" },
        { issueId: "1", branchId: "p3", strength: "comment" },
        { issueId: "1", branchId: "p5", strength: "body" },
        { issueId: "2", branchId: "p9", strength: "body" },
      ],
    );
    expect(rows(root)).toEqual([
      { branch: false, title: "題名 1" },
      { branch: true, title: "PR p3" },
      { branch: true, title: "PR p9" },
      { branch: false, title: "題名 2" },
      { branch: true, title: "PR p9" },
    ]);
    const branches = [...root.querySelectorAll(".gantt-branch")];
    expect(branches[0]?.textContent).toContain("コメントで言及");
    expect(branches[1]?.textContent).not.toContain("コメントで言及");
    expect(branches.every((b) => b.querySelector(".gantt-bar, .gantt-due-only") === null)).toBe(
      true,
    );
    // 枝にならない(完了した)PR は、一覧にあることを数で伝える
    expect(root.querySelector(".branch-unlinked-note")?.textContent).toBe(
      "ほかの PR と MR は一覧に出ています(1件)",
    );
  });

  describe("親課題と子課題(parent-child/see-issue-tree、hide-children)", () => {
    const tasks = () => [
      task("a", { due: "2026-12-05", title: "親課題" }),
      task("b", { due: "2026-12-04", title: "子課題", parentId: "a" }),
      task("z", { due: "2026-12-08", title: "別の課題" }),
      pull("p1"),
      pull("p2"),
    ];
    const links: Link[] = [
      { issueId: "a", branchId: "p1", strength: "body" },
      { issueId: "b", branchId: "p2", strength: "body" },
    ];
    const depths = (root: HTMLElement) =>
      [...root.querySelectorAll(".gantt-row, .gantt-branch")].map(
        (row) => row.className.match(/gantt-depth-(\d)/)?.[1],
      );

    it("親課題の下に、親の枝、子課題、子課題の枝の順で出し、深さを持たせる。子課題には読み上げの印が付く", async () => {
      const root = await mount(tasks(), links);
      expect(rows(root).map((r) => r.title)).toEqual([
        "親課題",
        "PR p1",
        "子課題",
        "PR p2",
        "別の課題",
      ]);
      expect(depths(root)).toEqual([undefined, "2", "2", "3", undefined]);
      const child = [...root.querySelectorAll(".gantt-row")][1];
      expect(child?.querySelector(".visually-hidden")?.textContent).toBe("子課題: ");
      expect(root.querySelector(".gantt-row .visually-hidden")).toBe(
        child?.querySelector(".visually-hidden") ?? null,
      );
    });

    it("子課題を隠すと、子課題と子課題の枝だけを隠す。棒と進捗横棒の件数は変わらない", async () => {
      const shown = await mount(tasks(), links);
      const total = shown.querySelector(".progress-gauge")?.textContent;
      await act(() => {
        render(null, shown);
      });
      shown.remove();
      const root = await mount(tasks(), links, { hideChildren: true });
      expect(rows(root).map((r) => r.title)).toEqual(["親課題", "PR p1", "別の課題"]);
      expect(root.querySelector(".progress-gauge")?.textContent).toBe(total);
      expect(root.querySelector(".branch-unlinked-note")).toBeNull();
    });

    it("親課題が見えない子課題は、子課題を隠しても最上位の行として残る", async () => {
      const root = await mount([tasks()[1] as BoardTask], [], { hideChildren: true });
      expect(rows(root).map((r) => r.title)).toEqual(["子課題"]);
      expect(depths(root)).toEqual([undefined]);
    });

    it("イナズマ線の縦の位置は、親子の木の順の行番号で測る", async () => {
      const root = await mount(tasks(), links);
      const points = root.querySelector("polyline")?.getAttribute("points") ?? "";
      expect(points.split(" ").map((p) => p.split(",")[1])).toEqual(["0.5", "2.5", "4.5"]);
    });
  });

  it("枝にならない PR と MR がなければ、一覧にあることの案内を出さない", async () => {
    const root = await mount(
      [task("1"), pull("p1")],
      [{ issueId: "1", branchId: "p1", strength: "body" }],
    );
    expect(root.querySelector(".branch-unlinked-note")).toBeNull();
  });

  it("サービスと種類の名前を、題名の左に出す", async () => {
    const root = await mount(
      [task("1", { service: "backlog" }), pull("p1", { service: "gitlab", kind: "merge_request" })],
      [{ issueId: "1", branchId: "p1", strength: "body" }],
    );
    expect(
      [...root.querySelectorAll(".gantt-title .icon-kind")].map((k) =>
        k.getAttribute("aria-label"),
      ),
    ).toEqual(["Backlog の課題", "GitLab のマージリクエスト"]);
  });

  it("題名は、openUrl があるときだけ、新しいタブで開くリンクにする", async () => {
    const root = await mount([
      task("1", { openUrl: "https://github.com/o/r/issues/1" }),
      task("2"),
    ]);
    const links = root.querySelectorAll<HTMLAnchorElement>(".gantt-name a");
    expect(links).toHaveLength(1);
    expect(links[0]?.target).toBe("_blank");
    expect(links[0]?.rel).toBe("noopener noreferrer");
  });

  it("今日の縦線を、今日の日の中ほどに引く", async () => {
    const root = await mount([task("1", { due: "2026-12-08" })]);
    expect(root.querySelector<HTMLElement>(".gantt-today")?.style.left).toBe("55%");
  });

  it("イナズマ線は、遅れている未完了の課題で期限の日へ曲がり、「遅れ n 日」を出す。完了と期限が先のものは今日の上を通る", async () => {
    const root = await mount([
      task("1", { due: "2026-12-08" }),
      task("2", { due: "2026-12-03" }),
      task("3", { due: "2026-12-02", closed: true, status: "closed" }),
      task("4"),
    ]);
    // 縦は行の真ん中。期限のない課題(4行目)は線に入れない
    expect(root.querySelector(".lightning-line polyline")?.getAttribute("points")).toBe(
      "55,0.5 25,1.5 55,2.5",
    );
    expect(root.querySelector(".lightning-line")?.getAttribute("viewBox")).toBe("0 0 100 4");
    expect(root.querySelectorAll(".lightning-late")).toHaveLength(0);
    const lateBar = [...root.querySelectorAll<HTMLElement>(".gantt-bar, .gantt-due-only")].find(
      (bar) => bar.getAttribute("title")?.includes("遅れ 3 日"),
    );
    expect(lateBar?.getAttribute("aria-label")).toBe("遅れ 3 日");
  });

  it("枝の行は線の点を持たず、縦の位置は枝の行も数える", async () => {
    const root = await mount(
      [task("1", { due: "2026-12-08" }), task("2", { due: "2026-12-03" }), pull("p1")],
      [{ issueId: "1", branchId: "p1", strength: "body" }],
    );
    expect(root.querySelector(".lightning-line polyline")?.getAttribute("points")).toBe(
      "55,0.5 25,2.5",
    );
  });

  it("範囲より前に期限がある遅れは、始まりの端に置き、日数は実際の期限から数える", async () => {
    const root = await mount([task("1", { due: "2026-11-26" })], [], {
      range: { start: "2026-11-26", end: "2026-12-01" },
    });
    expect(root.querySelector(".lightning-line polyline")?.getAttribute("points")).toBe(
      "8.333,0.5",
    );
    expect(root.querySelector(".lightning-late")).toBeNull();
    expect(root.querySelector(".gantt-row .gantt-due-only")?.getAttribute("title")).toContain(
      "遅れ 10 日",
    );
    expect(root.querySelector(".gantt-row .gantt-due-only")?.getAttribute("aria-label")).toBe(
      "遅れ 10 日",
    );
  });

  it("遅れは 9999 日を上限に出す", async () => {
    const root = await mount([task("1", { start: "1990-01-01", due: "1990-01-02" })], [], {
      range: { start: "1990-01-01", end: "1990-01-10" },
      today: "2026-12-06",
    });
    expect(root.querySelector(".lightning-late")).toBeNull();
    expect(root.querySelector(".gantt-row .gantt-bar")?.getAttribute("aria-label")).toBe(
      "遅れ 9999 日以上",
    );
  });

  it("線を隠すと、線と「遅れ n 日」を消し、今日の縦線は残す", async () => {
    const root = await mount([task("1", { due: "2026-12-03" })], [], { showLine: false });
    expect(root.querySelector(".lightning-line")).toBeNull();
    expect(root.querySelector(".lightning-late")).toBeNull();
    expect(root.querySelector(".gantt-today")).not.toBeNull();
  });

  it("進捗横棒をイナズマ線のスイッチより上に出す", async () => {
    const root = await mount([task("1", { start: "2026-12-01", due: "2026-12-08" })]);
    const gauge = root.querySelector(".progress-gauge");
    const switchLabel = root.querySelector(".lightning-switch");
    if (gauge === null || switchLabel === null)
      throw new Error("進捗横棒またはスイッチがありません");
    expect(
      gauge.compareDocumentPosition(switchLabel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(root.querySelectorAll(".progress-gauge-lane")).toHaveLength(3);
    expect(root.querySelector(".progress-gauge-scale-end")?.textContent).toBe("1件");
    expect(root.querySelector(".lightning-line")).not.toBeNull();
  });

  it("文字は HTML として解釈しない", async () => {
    const root = await mount([task("1", { title: "<b>太字</b>" })]);
    expect(root.querySelector(".gantt-name b")).toBeNull();
    expect(root.querySelector(".gantt-name")?.textContent).toBe("<b>太字</b>");
  });
  it("年月と日の2段の見出しを棒の範囲と同じ列で出す", async () => {
    const root = await mount([task("1", { start: "2026-12-30", due: "2027-01-02" })], [], {
      range: { start: "2026-12-30", end: "2027-01-02" },
      today: "2026-12-31",
    });
    expect(
      [...root.querySelectorAll(".gantt-calendar-month")].map((cell) => cell.textContent),
    ).toEqual(["2026年12月", "2027年1月"]);
    expect(
      [...root.querySelectorAll(".gantt-calendar-days [role='columnheader']")].map(
        (cell) => cell.textContent,
      ),
    ).toEqual(["30", "31●", "1", "2"]);
    expect(root.querySelectorAll(".gantt-track .gantt-calendar-day")).toHaveLength(4);
  });

  it("土日と祝日を見出し・本体の属性と分類で示し、今日に印を付ける", async () => {
    const root = await mount([task("1", { due: "2026-01-04" })], [], {
      range: { start: "2026-01-01", end: "2026-01-04" },
      today: "2026-01-01",
    });
    const headers = [
      ...root.querySelectorAll<HTMLElement>(".gantt-calendar-days [role='columnheader']"),
    ];
    expect(headers[0]?.className).toContain("gantt-calendar-holiday");
    expect(headers[0]?.className).toContain("gantt-calendar-today");
    expect(headers[0]?.getAttribute("title")).toContain("元日");
    expect(headers[0]?.getAttribute("aria-label")).toContain("今日");
    expect(headers[2]?.className).toContain("gantt-calendar-weekend");
    expect(headers[3]?.className).toContain("gantt-calendar-weekend");
    const body = [...root.querySelectorAll<HTMLElement>(".gantt-track .gantt-calendar-day")];
    expect(body[0]?.className).toContain("gantt-calendar-holiday");
    expect(body[2]?.className).toContain("gantt-calendar-weekend");
    expect(root.querySelector(".gantt-today")).not.toBeNull();
  });
});

describe("イナズマ線のスイッチ(docs/画面構成.md「ガント」)", () => {
  const state: BoardState = {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [task("1", { due: "2026-12-20" })],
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
  const button = (root: HTMLElement, name: string) =>
    [...root.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name);
  const lightningSwitch = (root: HTMLElement) =>
    root.querySelector<HTMLInputElement>(".gantt input[role='switch']");

  it("ガントの上のスイッチで、線を出すか出さないかを切り替える。開いたときは出す。ガントのときだけ出し、上の帯のボタンにはしない", async () => {
    host = document.createElement("div");
    document.body.append(host);
    await act(() => {
      render(
        <BoardPage query={{ project: "案件A" }} today="2026-12-26" api={api} />,
        host as HTMLElement,
      );
    });
    await act(() => Promise.resolve());
    const root = host;
    expect(button(root, "イナズマ線")).toBeUndefined();
    // 上の帯のスイッチは「子課題を隠す」だけで、イナズマ線はガントの上に置く
    expect(
      [...root.querySelectorAll(".board-bar input[role='switch']")].map((input) =>
        input.getAttribute("aria-label"),
      ),
    ).toEqual(["子課題を隠す"]);
    const toggle = lightningSwitch(root);
    expect(toggle?.closest(".gantt")).not.toBeNull();
    expect(toggle?.closest("label")?.textContent).toBe("イナズマ線");
    expect(toggle?.checked).toBe(true);
    expect(root.querySelector(".lightning-line")).not.toBeNull();

    await act(() => {
      toggle?.click();
    });
    expect(lightningSwitch(root)?.checked).toBe(false);
    expect(root.querySelector(".lightning-line")).toBeNull();
    expect(root.querySelector(".gantt-today")).not.toBeNull();

    await act(() => {
      button(root, "一覧")?.click();
    });
    expect(lightningSwitch(root)).toBeNull();
  });
});
