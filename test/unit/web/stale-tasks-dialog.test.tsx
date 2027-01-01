// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StaleTasksResponse } from "../../../src/core/messages";
import type { StaleCountOutcome, StaleDeleteOutcome } from "../../../src/web/board/api";
import { STALE_INPUT_DEBOUNCE_MS, StaleTasksDialog } from "../../../src/web/StaleTasksDialog";

let host: HTMLElement | undefined;
// act の外で外すと、まだ流れていない効果が、jsdom を片付けたあとのタイマーで動く
afterEach(async () => {
  if (host !== undefined) {
    const mounted = host;
    await act(() => {
      render(null, mounted);
    });
  }
  host?.remove();
});

const counts = (days: number, total: number): StaleTasksResponse => ({
  days,
  sources: [
    { sourceKey: "a", label: "org/front", count: total },
    { sourceKey: "b", projectName: "<b>案件K</b>", label: "org/back", count: 0 },
  ],
  total,
  cacheTotal: 10,
});

const wait = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, STALE_INPUT_DEBOUNCE_MS + 50));
  });

async function mount(
  options: {
    count?: (days: number) => Promise<StaleCountOutcome>;
    remove?: (days: number, expected: number) => Promise<StaleDeleteOutcome>;
    disabled?: boolean;
  } = {},
) {
  host = document.createElement("div");
  document.body.append(host);
  const count =
    options.count ??
    vi.fn((days: number) =>
      Promise.resolve<StaleCountOutcome>({ kind: "ok", counts: counts(days, 3) }),
    );
  const remove =
    options.remove ??
    vi.fn(() =>
      Promise.resolve<StaleDeleteOutcome>({
        kind: "deleted",
        result: { deleted: 3, remaining: 7 },
      }),
    );
  const onDeleted = vi.fn();
  await act(() => {
    render(
      <StaleTasksDialog
        count={count}
        remove={remove}
        disabled={options.disabled ?? false}
        onDeleted={onDeleted}
      />,
      host as HTMLElement,
    );
  });
  const trigger = host.querySelector<HTMLButtonElement>(".stale-tasks");
  const open = async () => {
    await act(() => {
      trigger?.click();
    });
    await wait();
  };
  const button = (name: string) =>
    [...(host?.querySelectorAll("button") ?? [])].find((b) => b.textContent === name);
  return { root: host, trigger, open, button, count, remove, onDeleted };
}

const type = async (input: HTMLInputElement, value: string) => {
  await act(() => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("StaleTasksDialog", () => {
  it("開くと、既定365日で件数を問い合わせ、取得元ごとと合計と4つの影響を文字として出す", async () => {
    const { root, open, count } = await mount();
    await open();
    expect(count).toHaveBeenCalledWith(365);
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("org/front: 3件");
    expect(dialog?.textContent).toContain("org/back(<b>案件K</b>): 0件");
    expect(dialog?.textContent).toContain("合計: 3件");
    expect(dialog?.querySelector("b")).toBeNull();
    expect(dialog?.querySelectorAll(".stale-effects li")).toHaveLength(4);
    expect(document.activeElement?.textContent).toBe("やめる");
  });

  it("更新中は押せない", async () => {
    const { trigger } = await mount({ disabled: true });
    expect(trigger?.disabled).toBe(true);
  });

  it("日数を変えると、入力が止まってから1回だけ問い合わせ直す", async () => {
    const { root, open, count } = await mount();
    await open();
    const input = root.querySelector("input") as HTMLInputElement;
    await type(input, "3");
    await type(input, "30");
    await wait();
    expect(count).toHaveBeenCalledTimes(2);
    expect(count).toHaveBeenLastCalledWith(30);
  });

  it("日数が範囲外なら、問い合わせず、理由を出し、削除するを出さない", async () => {
    const { root, open, count, button } = await mount();
    await open();
    const input = root.querySelector("input") as HTMLInputElement;
    for (const bad of ["0", "3651", "1.5", ""]) {
      await type(input, bad);
      await wait();
      expect(root.querySelector('[role="alert"]')?.textContent).toContain("1〜3650の整数");
      expect(button("削除する")).toBeUndefined();
    }
    expect(count).toHaveBeenCalledTimes(1);
  });

  it("0件のときは、0件と出し、削除するを出さない", async () => {
    const { open, button, root } = await mount({
      count: () => Promise.resolve({ kind: "ok", counts: counts(365, 0) }),
    });
    await open();
    expect(root.textContent).toContain("対象の課題は0件です");
    expect(button("削除する")).toBeUndefined();
  });

  it("件数を数えられないときは、削除するを出さない", async () => {
    const { open, button, root } = await mount({
      count: () => Promise.resolve({ kind: "failed" }),
    });
    await open();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("数えられません");
    expect(button("削除する")).toBeUndefined();
  });

  it("やめるとEscapeでは削除を呼ばず、起点へフォーカスを戻す", async () => {
    const { root, open, button, remove, trigger } = await mount();
    await open();
    await act(() => {
      button("やめる")?.click();
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await open();
    await act(() => {
      root
        .querySelector('[role="dialog"]')
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });

  it("Tab はダイアログの中で循環する", async () => {
    const { root, open } = await mount();
    await open();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    const controls = [...dialog.querySelectorAll<HTMLElement>("button, input")];
    controls.at(-1)?.focus();
    const forward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(() => {
      controls.at(-1)?.dispatchEvent(forward);
    });
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(controls[0]);
    const back = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    await act(() => {
      controls[0]?.dispatchEvent(back);
    });
    expect(document.activeElement).toBe(controls.at(-1));
  });

  it("削除するで、確かめた件数と日数で削除を呼び、閉じて、結果を role=status で伝え、描き直しを頼む", async () => {
    const { root, open, button, remove, onDeleted } = await mount();
    await open();
    await act(async () => {
      button("削除する")?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(remove).toHaveBeenCalledWith(365, 3);
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(root.querySelector('p[role="status"]')?.textContent).toBe(
      "古い課題を3件削除しました。控えに残った課題は7件です。",
    );
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("409(件数が変わった)では、新しい件数を出し、閉じず、確かめ直しを促す", async () => {
    const { root, open, button, onDeleted } = await mount({
      remove: () => Promise.resolve({ kind: "changed", current: counts(365, 5) }),
    });
    await open();
    await act(async () => {
      button("削除する")?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("合計: 5件");
    expect(dialog?.textContent).toContain("確かめ直してください");
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("更新中(busy)と失敗では、描き直さない", async () => {
    const busy = await mount({ remove: () => Promise.resolve({ kind: "busy" }) });
    await busy.open();
    await act(async () => {
      busy.button("削除する")?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(busy.root.querySelector('p[role="status"]')?.textContent).toContain("更新の途中");
    expect(busy.onDeleted).not.toHaveBeenCalled();
    await act(() => {
      render(null, busy.root);
    });
    busy.root.remove();

    const failed = await mount({ remove: () => Promise.resolve({ kind: "failed" }) });
    await failed.open();
    await act(async () => {
      failed.button("削除する")?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(failed.root.textContent).toContain("削除できませんでした");
    expect(failed.onDeleted).not.toHaveBeenCalled();
  });
});
