// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SettingsResponse } from "../../../../src/core/messages";
import type { SaveOutcome, SettingsApi } from "../../../../src/web/settings/api";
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
  vi.useRealTimers();
});

const v1: SettingsResponse = {
  revision: 1,
  projects: [{ name: "最初", sources: ["https://github.com/o/r"] }],
  credentials: [],
  members: [],
  milestoneGroups: [],
};
const v2: SettingsResponse = {
  ...v1,
  revision: 2,
  projects: [{ name: "外で変えた", sources: ["https://github.com/o/r"] }],
};

function setup(
  loads: SettingsResponse[],
  saveOutcome: SaveOutcome = { kind: "conflict", revision: 2 },
) {
  const load = vi.fn(() => Promise.resolve(loads.shift() ?? v2));
  const save = vi.fn(() => Promise.resolve(saveOutcome));
  const api: SettingsApi = {
    load,
    save,
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve({ people: [] }),
  };
  return { api, load, save };
}

async function mount(api: SettingsApi): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<SettingsPage api={api} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return host;
}

async function becomeVisible(): Promise<void> {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
  });
  await act(() => Promise.resolve());
}

async function typeName(root: HTMLElement, value: string): Promise<void> {
  const input = root.querySelector<HTMLInputElement>("input.project-name");
  await act(() => {
    if (input !== null) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}

const names = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLInputElement>("input.project-name")].map((i) => i.value);

describe("外で変わった設定", () => {
  it("ページが見える状態に戻ったとき、版が違い、下書きがなければ、読み直す", async () => {
    const { api } = setup([v1, v2]);
    const root = await mount(api);
    await becomeVisible();
    expect(names(root)).toEqual(["外で変えた"]);
    expect(root.querySelector("#outside-choice")).toBeNull();
  });

  it("下書きがあれば、読み直すか残すかを選ばせる。読み直すと、外の設定になる", async () => {
    const { api } = setup([v1, v2]);
    const root = await mount(api);
    await typeName(root, "入れた");
    await becomeVisible();
    expect(root.querySelector("#outside-choice")?.textContent).toContain(
      "設定が別の場所で変わりました",
    );
    expect(names(root)).toEqual(["入れた"]);
    await act(() => {
      root.querySelector<HTMLButtonElement>("#reload-outside")?.click();
    });
    expect(names(root)).toEqual(["外で変えた"]);
    expect(root.querySelector("#outside-choice")).toBeNull();
  });

  it("残すを選ぶと、入れた内容のまま、次の保存は新しい版で送る", async () => {
    const { api, save } = setup([v1, v2], { kind: "saved", settings: { ...v2, revision: 3 } });
    const root = await mount(api);
    await typeName(root, "入れた");
    await becomeVisible();
    await act(() => {
      root.querySelector<HTMLButtonElement>("#keep-draft")?.click();
    });
    expect(names(root)).toEqual(["入れた"]);
    expect(root.querySelector("#dirty")?.textContent).toBe("保存していない変更があります");
    await act(async () => {
      root.querySelector<HTMLButtonElement>("#save")?.click();
      await Promise.resolve();
    });
    expect(save).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ projects: [expect.objectContaining({ name: "入れた" })] }),
    );
  });

  it("版が同じなら、何もしない", async () => {
    const { api } = setup([v1, v1]);
    const root = await mount(api);
    await typeName(root, "入れた");
    await becomeVisible();
    expect(root.querySelector("#outside-choice")).toBeNull();
    expect(names(root)).toEqual(["入れた"]);
  });

  it("保存が 409 で断られたら、最新を読んで、選ばせる", async () => {
    const { api } = setup([v1, v2]);
    const root = await mount(api);
    await typeName(root, "入れた");
    await act(async () => {
      root.querySelector<HTMLButtonElement>("#save")?.click();
      await Promise.resolve();
    });
    await act(() => Promise.resolve());
    expect(root.querySelector("#outside-choice")).not.toBeNull();
  });

  it("定期の問い合わせはしない", async () => {
    vi.useFakeTimers();
    const { api, load } = setup([v1]);
    await mount(api);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    });
    expect(load).toHaveBeenCalledTimes(1);
  });
});
