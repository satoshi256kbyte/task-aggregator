// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RefetchDialog } from "../../../src/web/RefetchDialog";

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

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  const onConfirm = vi.fn();
  await act(() => {
    render(
      <RefetchDialog
        summary={{ api: { backlog: 1, github: 2, gitlab: 0 }, csv: 1 }}
        disabled={false}
        onConfirm={onConfirm}
      />,
      host as HTMLElement,
    );
  });
  return { root: host, onConfirm };
}

describe("RefetchDialog", () => {
  it("開いた直後は取消しにフォーカスし、取消し後は起点へ戻る", async () => {
    const { root, onConfirm } = await mount();
    const trigger = root.querySelector<HTMLButtonElement>(".refetch");
    await act(() => {
      trigger?.click();
    });
    expect(document.activeElement?.textContent).toBe("やめる");
    await act(() => {
      document.activeElement?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("Escape で閉じ、Tab はダイアログ内を循環する", async () => {
    const { root } = await mount();
    const trigger = root.querySelector<HTMLButtonElement>(".refetch");
    await act(() => {
      trigger?.click();
    });
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]');
    const buttons = [...(dialog?.querySelectorAll("button") ?? [])] as HTMLButtonElement[];
    expect(buttons).toHaveLength(2);
    await act(() => {
      buttons[1]?.focus();
      buttons[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(document.activeElement).toBe(buttons[0]);
    await act(() => {
      buttons[0]?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(buttons[1]);
    await act(() => {
      dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("確認するときだけ callback を呼ぶ", async () => {
    const { root, onConfirm } = await mount();
    await act(() => {
      root.querySelector<HTMLButtonElement>(".refetch")?.click();
    });
    await act(() => {
      [...root.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
        .find((button) => button.textContent === "取り直す")
        ?.click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
