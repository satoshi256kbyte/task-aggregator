// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { ProgressGroup } from "../../../../src/core/progress-gauge";
import { computeProgressGroups } from "../../../../src/core/progress-gauge";
import { ProgressGauge } from "../../../../src/web/board/ProgressGauge";
import type { BoardTask } from "../../../../src/core/messages";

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
    assigneeNames: ["山田"],
    tags: [],
    milestones: ["v1"],
    assigneeTip: null,
    ...over,
  };
}

async function mount(group: ProgressGroup) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<ProgressGauge group={group} dialogId="progress-dialog-test" />, host as HTMLElement);
  });
  return host;
}

describe("ProgressDialog", () => {
  it("ゲージのボタンに3つの値を含む名前を付け、開いたら閉じる操作へフォーカスする", async () => {
    const group = computeProgressGroups(
      [task("1"), task("2", { closed: true, closedAt: "2026-12-03" })],
      "2026-12-05",
    )[0];
    if (group === undefined) throw new Error("全体グループがありません");
    const root = await mount(group);
    const button = root.querySelector<HTMLButtonElement>(".progress-gauge");
    expect(button?.getAttribute("aria-label")).toContain("理想");
    expect(button?.getAttribute("aria-label")).toContain("計画");
    expect(button?.getAttribute("aria-label")).toContain("実績");
    expect(button?.textContent).toContain("理想 1.1件");
    expect(button?.querySelector(".progress-gauge-scale-end")?.textContent).toBe("2件");
    await act(() => {
      button?.click();
    });
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement?.textContent).toBe("閉じる");
  });

  it("Escape と Tab 循環で閉じ、閉じたら起点のゲージへフォーカスを戻す", async () => {
    const group = computeProgressGroups([task("1")], "2026-12-05")[0];
    if (group === undefined) throw new Error("全体グループがありません");
    const root = await mount(group);
    const button = root.querySelector<HTMLButtonElement>(".progress-gauge");
    await act(() => {
      button?.click();
    });
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]');
    const close = root.querySelector<HTMLButtonElement>('[role="dialog"] button');
    if (dialog === null || close === null || button === null)
      throw new Error("ダイアログがありません");
    close.focus();
    await act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(document.activeElement).toBe(close);
    await act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
