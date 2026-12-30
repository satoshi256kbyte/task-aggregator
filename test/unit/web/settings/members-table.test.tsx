// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { MemberRow } from "../../../../src/core/settings-messages";
import { lookupIssues } from "../../../../src/web/settings/issues";
import { MembersTable } from "../../../../src/web/settings/MembersTable";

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
  rows: MemberRow[],
  onChange: (rows: MemberRow[]) => void = () => undefined,
  issue = lookupIssues([]),
) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<MembersTable rows={rows} onChange={onChange} issue={issue} />, host as HTMLElement);
  });
  return host;
}

describe("担当者の対応表", () => {
  it("名前と表記を出し、足す、消す、表記を足す、表記を消すができる", async () => {
    const changes: MemberRow[][] = [];
    const rows = [{ name: "山田", accounts: ["taro", "t-yamada"] }];
    const root = await mount(rows, (next) => changes.push(next));
    expect(root.querySelector<HTMLInputElement>("input.member-name")?.value).toBe("山田");
    expect(
      [...root.querySelectorAll<HTMLInputElement>("input.member-account")].map((i) => i.value),
    ).toEqual(["taro", "t-yamada"]);
    const click = async (selector: string) => {
      await act(() => {
        root.querySelector<HTMLButtonElement>(selector)?.click();
      });
    };
    await click("#add-member");
    await click("[aria-label='担当者 1 に表記を足す']");
    await click("[aria-label='担当者 1 の表記 2 を消す']");
    await click("[aria-label='担当者 1 を消す']");
    expect(changes).toEqual([
      [...rows, { name: "", accounts: [""] }],
      [{ name: "山田", accounts: ["taro", "t-yamada", ""] }],
      [{ name: "山田", accounts: ["taro"] }],
      [],
    ]);
  });

  it("名前の重なりの理由を、その名前の横に出し、入力欄と結び付ける", async () => {
    const root = await mount(
      [
        { name: "山田", accounts: ["a"] },
        { name: "山田", accounts: ["b"] },
      ],
      () => undefined,
      lookupIssues([{ path: "members[1].name", code: "name-duplicate" }]),
    );
    const second = root.querySelectorAll<HTMLInputElement>("input.member-name")[1];
    expect(second?.getAttribute("aria-invalid")).toBe("true");
    expect(
      root.querySelector(`#${second?.getAttribute("aria-describedby") ?? "x"}`)?.textContent,
    ).toBe("名前が重なっています");
    expect(root.querySelectorAll("input.member-name")[0]?.hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("担当者の対応表の表記の文字", () => {
  it("HTML に見える表記と改行は、入力欄の文字として入り、要素にならない", async () => {
    const root = await mount([{ name: "", accounts: ["<b>x</b>", "a\nb"] }]);
    expect(root.querySelector("b")).toBeNull();
    expect(
      [...root.querySelectorAll<HTMLInputElement>("input.member-account")].map((i) => i.value),
    ).toEqual(["<b>x</b>", "ab"]);
  });
});
