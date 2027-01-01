// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BoardState, BoardTask, SourceStatus } from "../../../../src/core/messages";
import type { BoardApi, BoardQuery } from "../../../../src/web/board/api";
import { BoardPage } from "../../../../src/web/board/BoardPage";
import { showList } from "./support";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動いて document を探す
afterEach(async () => {
  vi.restoreAllMocks();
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
    due: "2026-12-20",
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: ["山田 太郎", "zed"],
    tags: [],
    milestones: [],
    assigneeTip: null,
    ...over,
  };
}

const source = (
  key: string,
  service: SourceStatus["service"],
  fetchedAt: string | null,
): SourceStatus => ({
  sourceKey: key,
  sourceLabel: key,
  service,
  fetchedAt,
  error: null,
});

function stateOf(over: Partial<BoardState> = {}): BoardState {
  return {
    projectName: "案件A",
    scope: { kind: "project" },
    tasks: [],
    sources: [source("github:github.com/o/r", "github", "2026-12-10T00:00:00Z")],
    links: [],
    refresh: { running: false, done: 0, total: 0, generation: 0, finishedAt: null, failed: [] },
    ...over,
  };
}

async function mount(
  state: BoardState | "not-found",
  query: BoardQuery = { project: "案件A" },
  list = true,
) {
  const api: BoardApi = {
    nav: () =>
      Promise.resolve({
        projects: [],
        missingConnections: [],
        cacheRebuilt: false,
        refetch: { api: { backlog: 0, github: 0, gitlab: 0 }, csv: 0 },
      }),
    state: () =>
      Promise.resolve(state === "not-found" ? { kind: "not-found" } : { kind: "ok", state }),
    refresh: () => Promise.resolve({ kind: "failed" }),
    refetch: () => Promise.resolve({ kind: "failed" }),
    status: () => Promise.resolve(null),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<BoardPage query={query} today="2026-12-26" api={api} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  if (list) await showList(host);
  return host;
}

const rows = (root: HTMLElement) =>
  [...root.querySelectorAll("table.task-list tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map((td) => td.textContent),
  );

describe("課題の画面の一覧(docs/画面構成.md「一覧」)", () => {
  it("種類、タスク、取得元、状態、担当、開始日、期限の列を、送られた並びで出す。担当は全員", async () => {
    const root = await mount(
      stateOf({ tasks: [task("1"), task("2", { kind: "pull_request", due: null })] }),
    );
    expect([...root.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      "選ぶ",
      "種類",
      "タスク",
      "取得元",
      "状態",
      "担当",
      "開始日",
      "期限",
    ]);
    expect(rows(root)).toEqual([
      ["", "", "題名 1", "o/r", "open", "山田 太郎、zed", "", "2026-12-20"],
      ["", "", "題名 2不明", "o/r", "open", "山田 太郎、zed", "", ""],
    ]);
  });

  it("題名は、openUrl があるときだけ、新しいタブで開くリンクにする", async () => {
    const root = await mount(
      stateOf({ tasks: [task("1", { openUrl: "https://github.com/o/r/issues/1" }), task("2")] }),
    );
    const links = root.querySelectorAll("table a");
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("target")).toBe("_blank");
    expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("文字は HTML として解釈しない", async () => {
    const root = await mount(
      stateOf({ tasks: [task("1", { title: "<img src=x onerror=alert(1)>" })] }),
    );
    expect(root.querySelector("img")).toBeNull();
    expect(rows(root)[0]?.[2]).toBe("<img src=x onerror=alert(1)>");
  });

  it("一度も取っていなければ、更新を押すよう伝え、最終更新は未取得と出す", async () => {
    const root = await mount(
      stateOf({ sources: [source("github:github.com/o/r", "github", null)] }),
    );
    expect(root.textContent).toContain("課題がまだありません。更新を押してください。");
    expect(root.textContent).toContain("未取得の取得元があります");
  });

  it("最後に取った時刻を出す", async () => {
    const root = await mount(stateOf({ tasks: [task("1")] }));
    expect(root.querySelector(".last-refreshed")?.textContent).toBe(
      "最終更新: 2026-12-10T00:00:00Z",
    );
  });

  it("見出しのチェックで見えている行を全選択・全解除し、一部選択では途中状態を示す", async () => {
    const root = await mount(stateOf({ tasks: [task("1"), task("2")] }));
    const selectAll = root.querySelector<HTMLInputElement>(
      'input[aria-label="見えている課題をすべて選ぶ"]',
    );
    expect(selectAll?.checked).toBe(false);
    expect(selectAll?.indeterminate).toBe(false);
    await act(() => selectAll?.click());
    expect(
      [...root.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')].every(
        (input) => input.checked,
      ),
    ).toBe(true);
    expect(selectAll?.checked).toBe(true);
    await act(() => selectAll?.click());
    expect(
      [...root.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')].some(
        (input) => input.checked,
      ),
    ).toBe(false);
    const first = root.querySelector<HTMLInputElement>(
      'tbody input[aria-label="「題名 1」を選ぶ"]',
    );
    await act(() => first?.click());
    expect(selectAll?.indeterminate).toBe(true);
    await act(() => selectAll?.click());
    expect(
      [...root.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')].every(
        (input) => input.checked,
      ),
    ).toBe(true);
  });

  it("選んだ課題を新しいタブで開き、拒否時はポップアップの許可を案内する", async () => {
    const open = vi.spyOn(window, "open");
    open.mockReturnValueOnce(window).mockReturnValueOnce(null);
    const root = await mount(
      stateOf({
        tasks: [
          task("1", { openUrl: "https://github.com/o/r/issues/1" }),
          task("2", { openUrl: "https://github.com/o/r/issues/2" }),
        ],
      }),
    );
    await act(() =>
      root.querySelector<HTMLInputElement>('tbody input[aria-label="「題名 1」を選ぶ"]')?.click(),
    );
    await act(() =>
      root.querySelector<HTMLInputElement>('tbody input[aria-label="「題名 2」を選ぶ"]')?.click(),
    );
    await act(() =>
      [...root.querySelectorAll<HTMLButtonElement>(".list-actions button")]
        .find((button) => button.textContent.startsWith("選んだ課題をブラウザで開く"))
        ?.click(),
    );
    expect(open).toHaveBeenNthCalledWith(1, "https://github.com/o/r/issues/1", "_blank");
    expect(root.querySelector(".copy-note")?.textContent).toContain("ポップアップを許可");
    expect(
      root.querySelector<HTMLInputElement>('tbody input[aria-label="「題名 1」を選ぶ"]')?.checked,
    ).toBe(true);
  });
  it("一度に開く課題を10件に制限し、超えた件数を知らせる", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(window);
    const tasks = Array.from({ length: 11 }, (_, index) =>
      task(String(index), { openUrl: `https://github.com/o/r/issues/${String(index)}` }),
    );
    const root = await mount(stateOf({ tasks }));
    await act(() =>
      root
        .querySelector<HTMLInputElement>('input[aria-label="見えている課題をすべて選ぶ"]')
        ?.click(),
    );
    await act(() =>
      [...root.querySelectorAll<HTMLButtonElement>(".list-actions button")]
        .find((button) => button.textContent.startsWith("選んだ課題をブラウザで開く"))
        ?.click(),
    );
    expect(open).toHaveBeenCalledTimes(10);
    expect(root.querySelector(".copy-note")?.textContent).toContain("上限を超えた 1件");
  });

  it("知らない案件は、選び直すよう伝える", async () => {
    const root = await mount("not-found");
    expect(root.querySelector("[role='alert']")?.textContent).toContain("見つかりません");
  });
});

describe("見せ方の切り替え(docs/画面構成.md「課題の画面」)", () => {
  const pressed = (root: HTMLElement) =>
    [...root.querySelectorAll(".view-modes button[aria-pressed='true']")].map((b) => b.textContent);

  it("開き直すと、一覧を見ていてもガントに戻る。状態は保存しない", async () => {
    const root = await mount(stateOf({ tasks: [task("1")] }));
    expect(pressed(root)).toEqual(["一覧"]);
    await act(() => {
      render(null, root);
    });
    root.remove();

    const again = await mount(stateOf({ tasks: [task("1")] }), { project: "案件A" }, false);
    expect(pressed(again)).toEqual(["ガント"]);
    expect(again.querySelector("table.task-list")).toBeNull();
    expect(again.querySelector("[aria-label='ガントチャート']")).not.toBeNull();
  });

  it("バーンダウンを選ぶと、一覧の代わりにバーンダウンの場所を出す", async () => {
    const root = await mount(stateOf({ tasks: [task("1")] }));
    const burndown = [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
      (b) => b.textContent === "バーンダウン",
    );
    await act(() => {
      burndown?.click();
    });
    expect(pressed(root)).toEqual(["バーンダウン"]);
    expect(root.querySelector("table.task-list")).toBeNull();
    expect(root.querySelector("[aria-label='バーンダウンチャート']")).not.toBeNull();
  });
});

describe("子課題を隠す(parent-child/hide-children)", () => {
  const family = () =>
    stateOf({
      tasks: [
        task("a", { title: "親課題" }),
        task("b", { title: "子課題", parentId: "a" }),
        task("c", { title: "別の課題" }),
        task("p", { kind: "pull_request", title: "親のPR" }),
      ],
      links: [{ issueId: "a", branchId: "p", strength: "body" }],
    });
  const titlesOf = (root: HTMLElement) =>
    [...root.querySelectorAll("table.task-list tbody tr td:nth-child(3) .task-title")].map(
      (el) => el.textContent,
    );
  const hideSwitch = (root: HTMLElement) =>
    root.querySelector<HTMLInputElement>("input[role='switch'][aria-label='子課題を隠す']");

  it("初期はオフで、子課題が親の下に出る。スイッチは「子課題を隠す」という名前を持つ", async () => {
    const root = await mount(family());
    expect(hideSwitch(root)?.checked).toBe(false);
    expect(hideSwitch(root)?.closest("label")?.textContent).toContain("子課題を隠す");
    expect(titlesOf(root)).toEqual(["親課題", "親のPR", "子課題", "別の課題"]);
  });

  it("オンにすると子課題を隠し、親の直接のPRは残す。オフに戻すと木が戻る。ページを開き直すとオフに戻る", async () => {
    const root = await mount(family());
    await act(() => {
      hideSwitch(root)?.click();
    });
    expect(hideSwitch(root)?.checked).toBe(true);
    expect(titlesOf(root)).toEqual(["親課題", "親のPR", "別の課題"]);
    await act(() => {
      hideSwitch(root)?.click();
    });
    expect(titlesOf(root)).toEqual(["親課題", "親のPR", "子課題", "別の課題"]);
    await act(() => {
      hideSwitch(root)?.click();
    });
    await act(() => {
      render(null, root);
    });
    root.remove();
    const again = await mount(family());
    expect(hideSwitch(again)?.checked).toBe(false);
  });

  it("ガントを見ているときも同じスイッチで子課題を隠す。バーンダウンでは出さない", async () => {
    const root = await mount(family(), { project: "案件A" }, false);
    expect(root.querySelectorAll(".gantt-row")).toHaveLength(3);
    await act(() => {
      hideSwitch(root)?.click();
    });
    expect(root.querySelectorAll(".gantt-row")).toHaveLength(2);
    const burndown = [...root.querySelectorAll<HTMLButtonElement>(".view-modes button")].find(
      (b) => b.textContent === "バーンダウン",
    );
    await act(() => {
      burndown?.click();
    });
    expect(hideSwitch(root)).toBeNull();
  });
});

describe("範囲(案件、サービス、取得元)", () => {
  const both = stateOf({
    sources: [
      source("github:github.com/o/r", "github", "2026-12-10T00:00:00Z"),
      source("backlog:b.example/P", "backlog", "2026-12-10T00:00:00Z"),
    ],
    tasks: [task("g"), task("b", { service: "backlog", sourceKey: "backlog:b.example/P" })],
  });

  it("サービスの範囲では、そのサービスだけを出し、サービスの印であとから足せる", async () => {
    const root = await mount({ ...both, scope: { kind: "service", service: "github" } });
    expect(rows(root).map((r) => r[2])).toEqual(["題名 g"]);
    const backlog = [...root.querySelectorAll(".service-toggles button")].find(
      (b) => b.textContent === "Backlog",
    ) as HTMLButtonElement;
    expect(backlog.getAttribute("aria-pressed")).toBe("false");
    await act(() => {
      backlog.click();
    });
    expect(rows(root).map((r) => r[2])).toEqual(["題名 g", "題名 b"]);
  });

  it("取得元の範囲では、その取得元だけを出し、サービスの印の代わりに案件の全部へ戻すリンクを出す", async () => {
    const root = await mount({
      ...both,
      scope: { kind: "source", sourceKey: "backlog:b.example/P" },
    });
    expect(rows(root).map((r) => r[2])).toEqual(["題名 b"]);
    expect(root.querySelector(".service-toggles")).toBeNull();
    expect(root.querySelector("a.back-to-project")?.getAttribute("href")).toBe(
      `/?project=${encodeURIComponent("案件A")}`,
    );
  });
});

describe("日付の範囲(docs/画面構成.md「日付の範囲」)", () => {
  const dated = stateOf({
    tasks: [
      task("近い", { due: "2026-12-20" }),
      task("遅れ", { due: "2026-11-01" }),
      task("先", { start: "2027-02-01", due: "2027-02-10" }),
      task("終わった", { due: "2026-11-01", closed: true }),
      task("日付なし", { due: null }),
    ],
  });
  const titles = (root: HTMLElement) => rows(root).map((r) => r[2]);
  const button = (root: HTMLElement, text: string) =>
    [...root.querySelectorAll(".date-range button")].find(
      (b) => b.textContent === text,
    ) as HTMLButtonElement;

  it("既定は今日の14日前から28日後までで、遅れている未完了の課題と日付のない課題も出る", async () => {
    const root = await mount(dated);
    const inputs = root.querySelectorAll<HTMLInputElement>(".date-range input[type='date']");
    expect([...inputs].map((i) => i.value)).toEqual(["2026-12-12", "2027-01-23"]);
    expect(titles(root)).toEqual(["題名 近い", "題名 遅れ", "題名 日付なし"]);
  });

  it("左から、今日、前へ、始まり、終わり、次への順に並ぶ。今日がいちばんよく使うので一番左", async () => {
    const root = await mount(dated);
    const order = [...root.querySelectorAll(".date-range > button, .date-range > label")].map(
      (el) => (el.tagName === "LABEL" ? el.childNodes[0]?.textContent?.trim() : el.textContent),
    );
    expect(order).toEqual(["今日", "前へ", "始まり", "終わり", "次へ"]);
  });

  it("次へ、前へ、今日で範囲が動く", async () => {
    const root = await mount(dated);
    await act(() => {
      button(root, "次へ").click();
    });
    // 「近い」の期限は、新しい範囲より前で完了していないので、遅れとして残る
    expect(titles(root)).toEqual(["題名 近い", "題名 遅れ", "題名 先", "題名 日付なし"]);
    await act(() => {
      button(root, "前へ").click();
    });
    await act(() => {
      button(root, "前へ").click();
    });
    // 完了した課題も、範囲にかかれば出る
    expect(titles(root)).toEqual(["題名 遅れ", "題名 終わった", "題名 日付なし"]);
    await act(() => {
      button(root, "今日").click();
    });
    expect(titles(root)).toEqual(["題名 近い", "題名 遅れ", "題名 日付なし"]);
  });

  it("始まりを終わりより後にする値は受け付けない", async () => {
    const root = await mount(dated);
    const start = root.querySelector<HTMLInputElement>(".date-range input[type='date']");
    await act(() => {
      if (start === null) return;
      start.value = "2027-12-31";
      start.dispatchEvent(new Event("change"));
    });
    expect(root.querySelector<HTMLInputElement>(".date-range input")?.value).toBe("2026-12-12");
  });

  it("範囲にかかる課題がなければ、範囲を動かすよう伝える", async () => {
    const root = await mount(
      stateOf({ tasks: [task("先", { start: "2027-02-01", due: "2027-02-10" })] }),
    );
    expect(root.textContent).toContain("この範囲にかかる課題はありません");
  });
});
