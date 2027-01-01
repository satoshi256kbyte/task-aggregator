// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsResponse } from "../../../../src/core/messages";
import type { SettingsApi } from "../../../../src/web/settings/api";
import { SettingsPage } from "../../../../src/web/settings/SettingsPage";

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

const settings: SettingsResponse = {
  revision: 1,
  projects: [{ name: "A", sources: ["https://github.com/o/r"] }],
  credentials: [{ urlPrefix: "https://github.com/o/", tokenEnv: "T" }],
  members: [{ name: "山田", accounts: ["a"] }],
  milestoneGroups: [{ name: "v1", milestones: ["a", "b"] }],
};
const api: SettingsApi = {
  load: () => Promise.resolve(settings),
  save: () => Promise.resolve({ kind: "failed" }),
  presence: () => Promise.resolve(null),
  assignees: () => Promise.resolve({ people: [] }),
};

async function mount(): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<SettingsPage api={api} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return host;
}

async function key(target: Element | null, name: string): Promise<void> {
  await act(() => {
    target?.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

const selected = (root: HTMLElement) =>
  root.querySelector("[role='tab'][aria-selected='true']")?.id;

describe("キーボードだけで操作できる", () => {
  it("選んでいるタブだけが Tab で入れる。矢印、Home、End でタブを移り、フォーカスも移る", async () => {
    const root = await mount();
    expect(
      [...root.querySelectorAll("[role='tab']")].map((t) => t.getAttribute("tabindex")),
    ).toEqual(["0", "-1", "-1", "-1"]);
    await key(document.getElementById("tab-projects"), "ArrowRight");
    expect(selected(root)).toBe("tab-credentials");
    expect(document.activeElement?.id).toBe("tab-credentials");
    await key(document.getElementById("tab-credentials"), "End");
    expect(selected(root)).toBe("tab-milestoneGroups");
    await key(document.getElementById("tab-milestoneGroups"), "ArrowRight");
    expect(selected(root)).toBe("tab-projects");
    await key(document.getElementById("tab-projects"), "ArrowLeft");
    expect(selected(root)).toBe("tab-milestoneGroups");
    await key(document.getElementById("tab-milestoneGroups"), "Home");
    expect(selected(root)).toBe("tab-projects");
  });

  it("どの表でも、入力欄とボタンに読み上げの名前があり、ボタンは button 要素", async () => {
    const root = await mount();
    for (const id of ["tab-projects", "tab-credentials", "tab-members", "tab-milestoneGroups"]) {
      await act(() => {
        document.getElementById(id)?.click();
      });
      const fields = [
        ...root.querySelectorAll("[role='tabpanel'] input, [role='tabpanel'] select"),
      ];
      expect(fields.length).toBeGreaterThan(0);
      for (const field of fields) expect(field.getAttribute("aria-label") ?? "").not.toBe("");
      for (const button of root.querySelectorAll("[role='tabpanel'] button")) {
        expect(button.getAttribute("type")).toBe("button");
        expect((button.getAttribute("aria-label") ?? button.textContent).trim()).not.toBe("");
      }
    }
  });
});
