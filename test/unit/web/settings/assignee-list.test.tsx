// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { Person } from "../../../../src/core/assignee";
import type { AssigneesResponse, SettingsResponse } from "../../../../src/core/messages";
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

const SETTINGS: SettingsResponse = {
  revision: 1,
  projects: [],
  credentials: [],
  members: [],
  milestoneGroups: [],
};

const PEOPLE: Person[] = [
  {
    kind: "member",
    displayName: "山田 太郎",
    spellings: [
      { spelling: "t-yamada", service: "gitlab" },
      { spelling: "taro", service: "github" },
    ],
    auto: false,
  },
  {
    kind: "auto",
    displayName: "<b>Hanako</b>",
    spellings: [
      { spelling: "<b>Hanako</b>", service: "github" },
      { spelling: "<b>hanako</b>", service: "backlog" },
    ],
    auto: true,
  },
];

async function mount(answers: (AssigneesResponse | null)[]) {
  let calls = 0;
  const api: SettingsApi = {
    load: () => Promise.resolve(SETTINGS),
    save: () => Promise.resolve({ kind: "saved", settings: { ...SETTINGS, revision: 2 } }),
    presence: () => Promise.resolve({ entries: [] }),
    assignees: () => {
      const answer = answers[Math.min(calls, answers.length - 1)] ?? null;
      calls += 1;
      return Promise.resolve(answer);
    },
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<SettingsPage api={api} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  const tab = [...host.querySelectorAll<HTMLButtonElement>("[role='tab']")].find(
    (b) => b.textContent === "担当者の対応表",
  );
  await act(() => {
    tab?.click();
  });
  return { root: host, calls: () => calls };
}

const rows = (root: HTMLElement) =>
  [...root.querySelectorAll(".assignee-list li")].map((li) => ({
    name: li.querySelector(".assignee-name")?.textContent,
    auto: li.querySelector(".assignee-auto")?.textContent ?? null,
    spellings: li.querySelector(".assignee-spellings")?.textContent,
  }));

describe("いまの名寄せ(docs/画面構成.md「担当者の名寄せを見る」)", () => {
  it("担当者の対応表のタブに、人ごとの元の表記とサービスを並べ、自動でまとめた組に印を付ける", async () => {
    const { root } = await mount([{ people: PEOPLE }]);
    expect(root.querySelector(".assignee-list h3")?.textContent).toBe("いまの名寄せ");
    expect(rows(root)).toEqual([
      { name: "山田 太郎", auto: null, spellings: "t-yamada(GitLab)、taro(GitHub)" },
      {
        name: "<b>Hanako</b>",
        auto: "自動でまとめた組",
        spellings: "<b>Hanako</b>(GitHub)、<b>hanako</b>(Backlog)",
      },
    ]);
    // 外から来た表記は、文字として入れる
    expect(root.querySelector(".assignee-list b")).toBeNull();
  });

  it("対象が0件なら、名寄せする担当者がいないと伝える", async () => {
    const { root } = await mount([{ people: [] }]);
    expect(root.querySelector(".assignee-list [role='status']")?.textContent).toBe(
      "名寄せする担当者がいません",
    );
  });

  it("読めなければ、読めなかったと伝える", async () => {
    const { root } = await mount([null]);
    expect(root.querySelector(".assignee-list [role='alert']")?.textContent).toBe(
      "名寄せの一覧を読めませんでした",
    );
  });

  it("保存したら、読み直して描き直す", async () => {
    const { root, calls } = await mount([{ people: [] }, { people: PEOPLE }]);
    expect(rows(root)).toEqual([]);
    const save = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "保存",
    );
    await act(async () => {
      save?.click();
      await Promise.resolve();
    });
    await act(() => Promise.resolve());
    expect(calls()).toBe(2);
    expect(rows(root).map((r) => r.name)).toEqual(["山田 太郎", "<b>Hanako</b>"]);
  });
});
