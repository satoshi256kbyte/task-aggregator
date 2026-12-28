// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { Link } from "../../../../src/core/links";
import type { BoardTask } from "../../../../src/core/messages";
import { GanttView } from "../../../../src/web/board/GanttView";

let host: HTMLElement | undefined;
afterEach(() => {
  if (host !== undefined) render(null, host);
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
    progressTasks,
    range = RANGE,
    today = TODAY,
  }: { progressTasks?: BoardTask[]; range?: typeof RANGE; today?: string } = {},
) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <GanttView
        tasks={tasks}
        progressTasks={progressTasks ?? tasks}
        links={links}
        range={range}
        today={today}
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

  it("日付範囲の外の課題も含めた全体の進捗横棒を出す", async () => {
    const root = await mount([task("1", { start: "2026-12-05", due: "2026-12-06" })], [], {
      progressTasks: [
        task("1", { start: "2026-12-05", due: "2026-12-06" }),
        task("2", { start: "2026-11-01", due: "2026-11-10" }),
      ],
    });
    const gauge = root.querySelector(".progress-gauge");
    expect(gauge?.getAttribute("aria-label")).toContain("理想");
    expect(gauge?.textContent).toContain("実績 2件");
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
