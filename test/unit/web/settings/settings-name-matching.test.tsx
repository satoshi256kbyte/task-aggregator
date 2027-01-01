// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsDocument, SettingsResponse } from "../../../../src/core/messages";
import { NAME_MATCHING_STORAGE_KEY } from "../../../../src/core/name-matching";
import type { SettingsApi } from "../../../../src/web/settings/api";
import { SettingsPage } from "../../../../src/web/settings/SettingsPage";
import type { HandoffStore } from "../../../../src/web/name-matching-store";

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

const initial: SettingsResponse = {
  revision: 3,
  projects: [],
  credentials: [],
  members: [{ name: "既存", accounts: ["old"] }],
  milestoneGroups: [{ name: "既存の組", milestones: ["old-a", "old-b"] }],
};

function memoryStore(raw?: string) {
  const data = new Map<string, string>();
  if (raw !== undefined) data.set(NAME_MATCHING_STORAGE_KEY, raw);
  const store: HandoffStore = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
  return { store, data };
}

async function mount(store: HandoffStore | null) {
  const saves: { revision: number; settings: SettingsDocument }[] = [];
  const api: SettingsApi = {
    load: () => Promise.resolve(initial),
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve({ people: [] }),
    save: (revision, settings) => {
      saves.push({ revision, settings });
      return Promise.resolve({
        kind: "saved",
        settings: { revision: revision + 1, ...settings },
      });
    },
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<SettingsPage api={api} nameMatchingStore={store} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  return { root: host, saves };
}

const handoff = (spellings: string[]) =>
  JSON.stringify({ version: 1, kind: "assignee", spellings });
const milestoneHandoff = (spellings: string[]) =>
  JSON.stringify({ version: 1, kind: "milestone", spellings });
const q = (root: HTMLElement, selector: string) => root.querySelector<HTMLElement>(selector);
const values = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll<HTMLInputElement>(selector)].map((i) => i.value);

async function openMembers(root: HTMLElement) {
  await act(() => {
    q(root, "#tab-members")?.click();
  });
}

async function type(input: HTMLInputElement | null, value: string) {
  await act(() => {
    if (input === null) return;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("設定の画面が受け取る名寄せの表記", () => {
  it("担当者の対応表を開き、名前が空で表記が入った新しい行を、既存の行の下に足す。保存していない変更になる", async () => {
    const { store, data } = memoryStore(handoff(["yamada", "<b>x</b>"]));
    const { root } = await mount(store);
    expect(q(root, "#tab-members")?.getAttribute("aria-selected")).toBe("true");
    expect(values(root, "input.member-name")).toEqual(["既存", ""]);
    expect(values(root, "input.member-account")).toEqual(["old", "yamada", "<b>x</b>"]);
    expect(root.querySelector("b")).toBeNull();
    expect(q(root, "#dirty")?.textContent).toBe("保存していない変更があります");
    expect(q(root, "#banner")?.textContent).toContain("2件");
    expect(q(root, "#banner")?.textContent).not.toContain("yamada");
    expect(data.size).toBe(0);
  });

  it("名前を入れて保存すると、既存の保存で1回だけ送る", async () => {
    const { store } = memoryStore(handoff(["yamada", "t-yamada"]));
    const { root, saves } = await mount(store);
    await type(
      root.querySelectorAll<HTMLInputElement>("input.member-name")[1] ?? null,
      "山田 太郎",
    );
    await act(() => {
      q(root, "#save")?.click();
    });
    await act(() => Promise.resolve());
    expect(saves).toEqual([
      {
        revision: 3,
        settings: {
          projects: [],
          credentials: [],
          members: [
            { name: "既存", accounts: ["old"] },
            { name: "山田 太郎", accounts: ["yamada", "t-yamada"] },
          ],
          milestoneGroups: [{ name: "既存の組", milestones: ["old-a", "old-b"] }],
        },
      },
    ]);
    expect(q(root, "#dirty")?.textContent).toBe("");
  });

  it("名前が空のまま保存したときは、既存の保存の検査に任せる(送る内容に空の名前が入る)", async () => {
    const { store } = memoryStore(handoff(["a"]));
    const { root, saves } = await mount(store);
    await act(() => {
      q(root, "#save")?.click();
    });
    expect(saves[0]?.settings.members[1]).toEqual({ name: "", accounts: ["a"] });
  });

  it("一時データがなければ、通常どおり案件のタブで現在の設定を出す", async () => {
    const { store } = memoryStore();
    const { root } = await mount(store);
    expect(q(root, "#tab-projects")?.getAttribute("aria-selected")).toBe("true");
    await openMembers(root);
    expect(values(root, "input.member-name")).toEqual(["既存"]);
    expect(q(root, "#dirty")?.textContent).toBe("");
  });

  it.each([
    ["形が違う", JSON.stringify({ version: 1, kind: "assignee", spellings: [1] })],
    ["未知の種類", JSON.stringify({ version: 1, kind: "tag", spellings: ["a"] })],
    ["JSON でない", "{secret"],
  ])("%s ときは、下書きに入れず、値を出さずに知らせ、一時データを消す", async (_name, raw) => {
    const { store, data } = memoryStore(raw);
    const { root } = await mount(store);
    await openMembers(root);
    expect(values(root, "input.member-account")).toEqual(["old"]);
    expect(q(root, "#dirty")?.textContent).toBe("");
    expect(q(root, "#banner")?.textContent).toContain("読めませんでした");
    expect(root.textContent).not.toContain("secret");
    expect(data.size).toBe(0);
  });

  it("開き直すと、一時データは残っていない(保存しなければ失われる)", async () => {
    const { store } = memoryStore(handoff(["a"]));
    await mount(store);
    await act(() => {
      render(null, host as HTMLElement);
    });
    host?.remove();
    const { root } = await mount(store);
    await openMembers(root);
    expect(values(root, "input.member-account")).toEqual(["old"]);
  });

  it("一時保存を使えない環境でも、通常どおり開く", async () => {
    const { root } = await mount(null);
    await openMembers(root);
    expect(values(root, "input.member-name")).toEqual(["既存"]);
  });
});

describe("設定の画面が受け取るマイルストーンの名前(match-milestones/start-from-board)", () => {
  it("マイルストーンの組を開き、題が空で名前が入った新しい行を、既存の行の下に足す。担当者の対応表には入れない", async () => {
    const { store, data } = memoryStore(
      milestoneHandoff(["v1.2 リリース", "<b>x</b>", "release-1.2"]),
    );
    const { root } = await mount(store);
    expect(q(root, "#tab-milestoneGroups")?.getAttribute("aria-selected")).toBe("true");
    expect(values(root, "input.milestone-group-name")).toEqual(["既存の組", ""]);
    expect(values(root, "input.milestone-group-milestone")).toEqual([
      "old-a",
      "old-b",
      "v1.2 リリース",
      "<b>x</b>",
      "release-1.2",
    ]);
    expect(root.querySelector("b")).toBeNull();
    expect(q(root, "#dirty")?.textContent).toBe("保存していない変更があります");
    expect(q(root, "#banner")?.textContent).toContain("3件");
    expect(q(root, "#banner")?.textContent).not.toContain("release-1.2");
    expect(data.size).toBe(0);
    await openMembers(root);
    expect(values(root, "input.member-account")).toEqual(["old"]);
  });

  it("題を入れて保存すると、既存の保存で1回だけ送る", async () => {
    const { store } = memoryStore(milestoneHandoff(["v1.2 リリース", "release-1.2"]));
    const { root, saves } = await mount(store);
    await type(
      root.querySelectorAll<HTMLInputElement>("input.milestone-group-name")[1] ?? null,
      "v1.2",
    );
    await act(() => {
      q(root, "#save")?.click();
    });
    await act(() => Promise.resolve());
    expect(saves).toEqual([
      {
        revision: 3,
        settings: {
          projects: [],
          credentials: [],
          members: [{ name: "既存", accounts: ["old"] }],
          milestoneGroups: [
            { name: "既存の組", milestones: ["old-a", "old-b"] },
            { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
          ],
        },
      },
    ]);
    expect(q(root, "#dirty")?.textContent).toBe("");
  });
});
