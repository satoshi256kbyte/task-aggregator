// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CsvImportFile, CsvImportState } from "../../../../src/core/messages";
import { CSV_IMPORT_STORAGE_KEY } from "../../../../src/core/csv-import-handoff";
import type { CsvImportApi } from "../../../../src/web/csv-import/api";
import { CsvImportPage } from "../../../../src/web/csv-import/CsvImportPage";
import { createCsvImportStore } from "../../../../src/web/csv-import/store";
import { idle } from "./idle";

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

const file = (over: Partial<CsvImportFile> & { index: number }): CsvImportFile => ({
  name: `f${String(over.index)}.csv`,
  state: "imported",
  ...over,
});
const stateOf = (files: CsvImportFile[], over: Partial<CsvImportState> = {}): CsvImportState => ({
  ...idle,
  total: files.length,
  done: files.filter((f) => f.state !== "waiting").length,
  waiting: files.filter((f) => f.state === "waiting").length,
  files,
  ...over,
});

function fakeApi(over: Partial<CsvImportApi> = {}, initial: CsvImportState = idle) {
  const api: CsvImportApi = {
    state: () => Promise.resolve(initial),
    start: vi.fn(() =>
      Promise.resolve({
        kind: "started" as const,
        state: stateOf([file({ index: 0, state: "reading" })], { running: true, done: 0 }),
      }),
    ),
    decide: vi.fn(() => Promise.resolve({ kind: "ok" as const, state: idle })),
    close: vi.fn(() => Promise.resolve(idle)),
    ...over,
  };
  return api;
}

async function mount(api: CsvImportApi, extra: Partial<Parameters<typeof CsvImportPage>[0]> = {}) {
  const store = createCsvImportStore(api, 100000);
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <CsvImportPage api={api} store={store} handoffStore={null} {...extra} />,
      host as HTMLElement,
    );
  });
  await act(() => Promise.resolve());
  return { root: host, store };
}

const csv = (name: string, size = 10, modified = 1000) =>
  new File(["x".repeat(size)], name, { type: "text/csv", lastModified: modified });

async function pick(root: HTMLElement, files: File[]) {
  const input = root.querySelector<HTMLInputElement>("input[type=file]");
  if (input === null) throw new Error("input");
  Object.defineProperty(input, "files", { value: files, configurable: true });
  await act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function drop(root: HTMLElement, files: File[]) {
  const zone = root.querySelector("[data-testid=csv-drop]");
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  return act(() => {
    zone?.dispatchEvent(event);
  });
}

const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );

const fieldsetInputs = (root: HTMLElement, n: number) =>
  root.querySelectorAll<HTMLInputElement>("fieldset")[n]?.querySelectorAll("input");

describe("CSV を渡す", () => {
  it("ファイル選択で一覧に入り、同じものは1つにまとまり、外せる", async () => {
    const { root } = await mount(fakeApi());
    expect((button(root, "取り込みを始める") as HTMLButtonElement).disabled).toBe(true);
    await pick(root, [csv("a.csv"), csv("a.csv"), csv("b.csv")]);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(2);
    await pick(root, [csv("a.csv")]);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(2);
    await act(() => {
      button(root, "a.csv を外す")?.click();
    });
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(1);
    expect((button(root, "取り込みを始める") as HTMLButtonElement).disabled).toBe(false);
  });

  it("ドロップでも同じ一覧に入る。何も落とさなければ変わらない", async () => {
    const { root } = await mount(fakeApi());
    await drop(root, [csv("d.csv")]);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(1);
    await drop(root, []);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(1);
    const over = new Event("dragover", { bubbles: true, cancelable: true });
    await act(() => {
      root.querySelector("[data-testid=csv-drop]")?.dispatchEvent(over);
    });
    expect(over.defaultPrevented).toBe(true);
    expect(root.querySelector(".csv-drop-over")).not.toBeNull();
    await act(() => {
      root
        .querySelector("[data-testid=csv-drop]")
        ?.dispatchEvent(new Event("dragleave", { bubbles: true }));
    });
    expect(root.querySelector(".csv-drop-over")).toBeNull();
  });

  it("渡す場所の外へ落としたファイルは、ブラウザーの標準の動きを止める", async () => {
    await mount(fakeApi());
    const event = new Event("drop", { bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("CSV でないものと大きすぎるものは、名前と理由を role=alert で伝える", async () => {
    const { root } = await mount(fakeApi());
    await pick(root, [csv("a.txt"), csv("big.csv", 10 * 1024 * 1024 + 1), csv("ok.csv")]);
    const alert = root.querySelector(".csv-rejected");
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain("a.txt: CSV ではありません");
    expect(alert?.textContent).toContain("big.csv: 大きすぎます");
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(1);
  });

  it("始めると、一覧を空にして、進み具合を出す。名前は HTML として解釈しない", async () => {
    const api = fakeApi();
    const { root } = await mount(api);
    await pick(root, [csv("<b>x</b>.csv")]);
    expect(root.querySelector("b")).toBeNull();
    await act(() => {
      button(root, "取り込みを始める")?.click();
    });
    await act(() => Promise.resolve());
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(0);
    expect(root.querySelector("progress")?.getAttribute("aria-label")).toBe(
      "CSV の取り込みの進み具合",
    );
    expect(root.querySelector(".csv-count")?.textContent).toBe("0/1");
  });

  it.each([
    ["busy", "選択待ちが残っています"],
    ["invalid", "渡せない CSV があります"],
    ["too-large", "大きすぎます"],
    ["failed", "始められませんでした"],
  ] as const)("%s のとき、一覧を残して伝える", async (kind, text) => {
    const api = fakeApi({
      start: () => Promise.resolve(kind === "invalid" ? { kind, errors: [] } : ({ kind } as never)),
    });
    const { root } = await mount(api);
    await pick(root, [csv("a.csv")]);
    await act(() => {
      button(root, "取り込みを始める")?.click();
    });
    await act(() => Promise.resolve());
    expect(root.querySelector("[role=alert]:not(.csv-rejected)")?.textContent).toContain(text);
    expect(root.querySelectorAll(".csv-picked li")).toHaveLength(1);
  });

  it("始めていない一覧があるときだけ、離脱の確認を出す", async () => {
    const { root } = await mount(fakeApi());
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    await pick(root, [csv("a.csv")]);
    expect(leave()).toBe(true);
  });
});

const waitingState = stateOf([
  file({
    index: 0,
    state: "waiting",
    projectKey: "SHR",
    candidates: [
      { id: "c1", projectNames: ["案件1"], host: "one.example", key: "SHR", csvPath: false },
      { id: "c2", projectNames: ["案件2"], host: "two.example", key: "SHR", csvPath: true },
    ],
  }),
  file({ index: 1, state: "waiting", projectKey: "QQQ", candidates: [] }),
  file({
    index: 2,
    state: "imported",
    target: { projectNames: ["A", "B"], sourceLabel: "ABC" },
    skippedRows: 2,
  }),
  file({ index: 3, state: "failed", reason: "no-key" }),
  file({ index: 4, state: "superseded" }),
  file({ index: 5, state: "expired" }),
]);

describe("選択待ちと結果", () => {
  it("候補をラジオで選んで進める。選ばないものは残す", async () => {
    const api = fakeApi({}, waitingState);
    const onSettled = vi.fn();
    const { root } = await mount(api, { onSettled });
    const fieldsets = root.querySelectorAll("fieldset");
    expect(fieldsets).toHaveLength(2);
    expect(fieldsets[0]?.querySelector("legend")?.textContent).toBe("f0.csv");
    expect(fieldsets[0]?.textContent).toContain("案件2、two.example、SHR");
    expect(fieldsets[0]?.textContent).toContain("次の更新は、その場所のファイルで置き換えます");
    expect(fieldsets[1]?.textContent).toContain("案件の追加へ進む");
    const submit = button(root, "選んで進める") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await act(() => {
      fieldsetInputs(root, 0)?.[1]?.click();
    });
    expect(submit.disabled).toBe(false);
    await act(() => {
      submit.click();
    });
    expect(api.decide).toHaveBeenCalledWith([{ index: 0, action: "target", target: "c2" }]);
    expect(onSettled).toHaveBeenCalled();
  });

  it("取り込まないを選べる", async () => {
    const api = fakeApi({}, waitingState);
    const { root } = await mount(api);
    await act(() => {
      fieldsetInputs(root, 1)?.[1]?.click();
    });
    await act(() => {
      button(root, "選んで進める")?.click();
    });
    expect(api.decide).toHaveBeenCalledWith([{ index: 1, action: "ignore" }]);
  });

  it("案件の追加へ進むは、キーだけを置いて設定の画面を開く。選択待ちは残す", async () => {
    const api = fakeApi({}, waitingState);
    const data = new Map<string, string>();
    const navigate = vi.fn();
    const { root } = await mount(api, {
      handoffStore: {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v),
        removeItem: (k) => void data.delete(k),
      },
      navigate,
    });
    await act(() => {
      fieldsetInputs(root, 1)?.[0]?.click();
    });
    await act(() => {
      button(root, "選んで進める")?.click();
    });
    expect(api.decide).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/settings");
    expect(JSON.parse(data.get(CSV_IMPORT_STORAGE_KEY) ?? "")).toEqual({
      version: 1,
      kind: "csv-import",
      key: "QQQ",
    });
  });

  it("一時的な保存が使えないときは、設定の画面へ進まず伝える", async () => {
    const navigate = vi.fn();
    const { root } = await mount(fakeApi({}, waitingState), { handoffStore: null, navigate });
    await act(() => {
      fieldsetInputs(root, 1)?.[0]?.click();
    });
    await act(() => {
      button(root, "選んで進める")?.click();
    });
    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelector("[role=alert]")?.textContent).toContain("一時的な保存が使えません");
  });

  it.each([
    ["busy", "終わってから、選び直してください"],
    ["invalid", "もう一度選んでください"],
  ] as const)("%s のとき、選択待ちを残して伝える", async (kind, text) => {
    const api = fakeApi({ decide: () => Promise.resolve({ kind } as never) }, waitingState);
    const { root } = await mount(api);
    await act(() => {
      fieldsetInputs(root, 1)?.[1]?.click();
    });
    await act(() => {
      button(root, "選んで進める")?.click();
    });
    await act(() => Promise.resolve());
    expect(root.querySelector("[role=alert]")?.textContent).toContain(text);
    expect(root.querySelectorAll("fieldset")).toHaveLength(2);
  });

  it("結果の行に、取り込み先、理由、飛ばした行が出る。閉じると空になる", async () => {
    const done = stateOf(waitingState.files.filter((f) => f.state !== "waiting"));
    const api = fakeApi({}, done);
    const { root } = await mount(api);
    const rows = [...root.querySelectorAll("tbody tr")].map((r) => r.textContent);
    expect(rows[0]).toContain("A、B / ABC");
    expect(rows[0]).toContain("2 行を飛ばしました");
    expect(rows[1]).toContain("プロジェクトキーが分かりません");
    expect(rows[2]).toContain("同じ取得元の新しい CSV があるので使いませんでした");
    expect(rows[3]).toContain("選ばれなかったので取り込みませんでした");
    await act(() => {
      button(root, "結果を閉じる")?.click();
    });
    await act(() => Promise.resolve());
    expect(api.close).toHaveBeenCalled();
    expect(root.querySelector("table")).toBeNull();
  });

  it("古いので取り込まなかった CSV は、それでも取り込める", async () => {
    const older = stateOf([file({ index: 0, state: "older", forceable: true })]);
    const api = fakeApi({}, older);
    const onSettled = vi.fn();
    const { root } = await mount(api, { onSettled });
    expect(root.querySelector("tbody")?.textContent).toContain("控えの方が新しい");
    await act(() => {
      button(root, "f0.csv をそれでも取り込む")?.click();
    });
    expect(api.decide).toHaveBeenCalledWith([{ index: 0, action: "force" }]);
    expect(onSettled).toHaveBeenCalled();
  });

  it.each([
    ["busy", "終わってから"],
    ["invalid", "読み直しました"],
  ] as const)("それでも取り込むが %s のとき、伝える", async (kind, text) => {
    const older = stateOf([file({ index: 0, state: "older", forceable: true })]);
    const api = fakeApi({ decide: () => Promise.resolve({ kind } as never) }, older);
    const { root } = await mount(api);
    await act(() => {
      button(root, "f0.csv をそれでも取り込む")?.click();
    });
    await act(() => Promise.resolve());
    expect(root.querySelector("[role=alert]")?.textContent).toContain(text);
  });

  it("進んでいる間は、結果を閉じられず、選ぶ操作も進められない", async () => {
    const running = stateOf(
      [
        file({ index: 0, state: "reading" }),
        file({ index: 1, state: "waiting", projectKey: "Q", candidates: [] }),
      ],
      { running: true },
    );
    const { root } = await mount(fakeApi({}, running));
    expect(button(root, "結果を閉じる")).toBeUndefined();
    expect(root.querySelector("h3")?.textContent).toContain("取り込み中");
    await act(() => {
      fieldsetInputs(root, 0)?.[0]?.click();
    });
    expect((button(root, "選んで進める") as HTMLButtonElement).disabled).toBe(true);
  });

  it("選ぶ場所へのボタンで、見出しへフォーカスを移す", async () => {
    const { root } = await mount(fakeApi({}, waitingState));
    await act(() => {
      button(root, "選ぶ場所へ")?.click();
    });
    expect(document.activeElement?.textContent).toContain("選択待ち 2件");
  });
});
