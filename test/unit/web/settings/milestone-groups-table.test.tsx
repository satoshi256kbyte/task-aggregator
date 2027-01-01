// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { MilestoneGroupRow } from "../../../../src/core/settings-messages";
import { lookupIssues } from "../../../../src/web/settings/issues";
import { MilestoneGroupsTable } from "../../../../src/web/settings/MilestoneGroupsTable";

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

async function mount(
  rows: MilestoneGroupRow[],
  onChange: (rows: MilestoneGroupRow[]) => void = () => undefined,
  issue = lookupIssues([]),
) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(
      <MilestoneGroupsTable rows={rows} onChange={onChange} issue={issue} />,
      host as HTMLElement,
    );
  });
  return host;
}

const names = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLInputElement>("input.milestone-group-milestone")].map(
    (i) => i.value,
  );

describe("マイルストーンの組", () => {
  it("組がなければ、そのことを出す", async () => {
    const root = await mount([]);
    expect(root.textContent).toContain("マイルストーンの組は、まだありません。");
  });

  it("題と名前を出し、足す、消す、名前を足す、名前を消す、題を直すができる", async () => {
    const changes: MilestoneGroupRow[][] = [];
    const rows = [{ name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] }];
    const root = await mount(rows, (next) => changes.push(next));
    expect(root.querySelector<HTMLInputElement>("input.milestone-group-name")?.value).toBe("v1.2");
    expect(names(root)).toEqual(["v1.2 リリース", "release-1.2"]);
    const click = async (selector: string) => {
      await act(() => {
        root.querySelector<HTMLButtonElement>(selector)?.click();
      });
    };
    await click("#add-milestone-group");
    await click("[aria-label='マイルストーンの組 1 に名前を足す']");
    await click("[aria-label='マイルストーンの組 1 の名前 2 を消す']");
    await click("[aria-label='マイルストーンの組 1 を消す']");
    await act(() => {
      const input = root.querySelector<HTMLInputElement>("input.milestone-group-name");
      if (input === null) return;
      input.value = "v1.3";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(() => {
      const input = root.querySelectorAll<HTMLInputElement>("input.milestone-group-milestone")[1];
      if (input === undefined) return;
      input.value = "v1.3-rc";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(changes).toEqual([
      [...rows, { name: "", milestones: ["", ""] }],
      [{ name: "v1.2", milestones: ["v1.2 リリース", "release-1.2", ""] }],
      [{ name: "v1.2", milestones: ["v1.2 リリース"] }],
      [],
      [{ name: "v1.3", milestones: ["v1.2 リリース", "release-1.2"] }],
      [{ name: "v1.2", milestones: ["v1.2 リリース", "v1.3-rc"] }],
    ]);
  });

  it("重なった名前の理由を、その名前の横に出し、入力欄と結び付ける", async () => {
    const root = await mount(
      [
        { name: "上", milestones: ["a", "b"] },
        { name: "下", milestones: ["b", "c"] },
      ],
      () => undefined,
      lookupIssues([{ path: "milestoneGroups[1].milestones[0]", code: "milestone-duplicate" }]),
    );
    const inputs = root.querySelectorAll<HTMLInputElement>("input.milestone-group-milestone");
    expect(inputs[2]?.getAttribute("aria-invalid")).toBe("true");
    expect(
      root.querySelector(`#${inputs[2]?.getAttribute("aria-describedby") ?? "x"}`)?.textContent,
    ).toBe("この名前は、ほかの組か、この組の中にもあります");
    expect(inputs[0]?.hasAttribute("aria-invalid")).toBe(false);
  });

  it("名前が2つ未満の理由と、題の理由を出す", async () => {
    const root = await mount(
      [{ name: "", milestones: ["a"] }],
      () => undefined,
      lookupIssues([
        { path: "milestoneGroups[0].name", code: "name-length" },
        { path: "milestoneGroups[0].milestones", code: "milestones-short" },
      ]),
    );
    expect(root.textContent).toContain("名前は1〜100文字にしてください");
    expect(root.textContent).toContain("名前を2つ以上入れてください");
    expect(root.querySelector("fieldset")?.getAttribute("aria-invalid")).toBe("true");
  });

  it("HTML に見える名前は、入力欄の文字として入り、要素にならない", async () => {
    const root = await mount([{ name: "<i>x</i>", milestones: ["<b>x</b>", "y"] }]);
    expect(root.querySelector("b")).toBeNull();
    expect(root.querySelector("i")).toBeNull();
    expect(names(root)).toEqual(["<b>x</b>", "y"]);
  });
});
