// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { AssigneeChoice } from "../../../../src/core/assignee";
import type { BoardTask } from "../../../../src/core/messages";
import { choiceKey } from "../../../../src/core/name-matching";
import { GanttView } from "../../../../src/web/board/GanttView";
import { TaskList } from "../../../../src/web/board/TaskList";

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

const yamada: AssigneeChoice = { displayName: "山田 太郎", spellings: ["yamada", "t-yamada"] };
const zed: AssigneeChoice = { displayName: "zed", spellings: ["zed"] };

function task(over: Partial<BoardTask> = {}): BoardTask {
  return {
    id: "1",
    kind: "issue",
    service: "github",
    title: "ログインを直す",
    status: "open",
    closed: false,
    start: "2026-12-02",
    due: "2026-12-08",
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "s",
    sourceLabel: "o/r",
    assigneeNames: ["山田 太郎", "zed"],
    assigneeChoices: [yamada, zed],
    tags: [],
    milestones: [],
    assigneeTip: null,
    parentId: null,
    ...over,
  };
}

function control(selected: string[] = []) {
  const toggled: AssigneeChoice[] = [];
  return {
    toggled,
    matching: {
      selected: new Set(selected),
      onToggle: (choice: AssigneeChoice) => {
        toggled.push(choice);
      },
    },
  };
}

function mountGantt(tasks: BoardTask[], matching?: ReturnType<typeof control>["matching"]) {
  host = document.createElement("div");
  document.body.append(host);
  render(
    <GanttView
      tasks={tasks}
      links={[]}
      range={{ start: "2026-12-01", end: "2026-12-10" }}
      today="2026-12-06"
      showLine={false}
      onShowLineChange={() => undefined}
      {...(matching === undefined ? {} : { nameMatching: matching })}
    />,
    host,
  );
  return host;
}

function mountList(tasks: BoardTask[], matching?: ReturnType<typeof control>["matching"]) {
  host = document.createElement("div");
  document.body.append(host);
  render(
    <TaskList
      entries={tasks.map((t) => ({ task: t, depth: 1 }))}
      selected={new Set()}
      sort={null}
      onSort={() => undefined}
      onToggle={() => undefined}
      onToggleAll={() => undefined}
      onCopy={() => undefined}
      {...(matching === undefined ? {} : { nameMatching: matching })}
    />,
    host,
  );
  return host;
}

describe("ガントの担当者名(名寄せ)", () => {
  it("通常は、課題の行に担当者名を文字として出し、ボタンにしない", () => {
    const root = mountGantt([task({ assigneeNames: ["<b>x</b>"], assigneeChoices: [] })]);
    expect(root.querySelector(".gantt-assignees")?.textContent).toBe("<b>x</b>");
    expect(root.querySelector(".gantt-assignees b")).toBeNull();
    expect(root.querySelector(".gantt-assignees button")).toBeNull();
  });

  it("担当者がいなければ、担当者の欄を出さない", () => {
    const root = mountGantt([task({ assigneeNames: [], assigneeChoices: [] })]);
    expect(root.querySelector(".gantt-assignees")).toBeNull();
  });

  it("名寄せ中は、名前ごとに aria-pressed のボタンにし、課題の題名を読み上げに含める", () => {
    const { matching } = control([choiceKey(yamada)]);
    const root = mountGantt([task()], matching);
    const buttons = [...root.querySelectorAll<HTMLButtonElement>(".gantt-assignees button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["山田 太郎", "zed"]);
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(buttons[0]?.getAttribute("aria-label")).toBe(
      "「ログインを直す」の担当者「山田 太郎」を選ぶ",
    );
    expect(buttons[0]?.type).toBe("button");
  });

  it("押すと、その選択肢を渡す", async () => {
    const { matching, toggled } = control();
    const root = mountGantt([task()], matching);
    await act(() => {
      root.querySelectorAll<HTMLButtonElement>(".gantt-assignees button")[1]?.click();
    });
    expect(toggled).toEqual([zed]);
  });
});

describe("一覧の担当者名(名寄せ)", () => {
  const cell = (root: HTMLElement) => root.querySelector("tbody tr td:nth-child(6)");

  it("通常は、これまでどおり「、」でつないだ文字", () => {
    expect(cell(mountList([task()]))?.textContent).toBe("山田 太郎、zed");
  });

  it("名寄せ中は、同じ意味のボタンにする", async () => {
    const { matching, toggled } = control([choiceKey(zed)]);
    const root = mountList([task()], matching);
    const buttons = [...(cell(root)?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    await act(() => {
      buttons[0]?.click();
    });
    expect(toggled).toEqual([yamada]);
  });

  it("選択肢がない課題は、名寄せ中でも文字のまま", () => {
    const root = mountList([task({ assigneeChoices: [] })], control().matching);
    expect(cell(root)?.querySelector("button")).toBeNull();
    expect(cell(root)?.textContent).toBe("山田 太郎、zed");
  });
});
