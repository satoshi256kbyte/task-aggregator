// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { EnvPresenceResponse } from "../../../../src/core/messages";
import type { CredentialRow } from "../../../../src/core/settings-messages";
import { CredentialsTable } from "../../../../src/web/settings/CredentialsTable";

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

function mount(
  rows: CredentialRow[],
  presence: EnvPresenceResponse | null,
  savedKeys: string[] = [],
  onChange: (rows: CredentialRow[]) => void = () => undefined,
): HTMLElement {
  host = document.createElement("div");
  document.body.append(host);
  void act(() => {
    render(
      <CredentialsTable
        rows={rows}
        savedKeys={savedKeys}
        presence={presence}
        onChange={onChange}
      />,
      host as HTMLElement,
    );
  });
  return host;
}

const texts = (root: HTMLElement, selector: string): (string | null)[] =>
  [...root.querySelectorAll(selector)].map((e) => e.textContent);

describe("トークンの割り当ての表", () => {
  it("保存済みの名前は「ある」「ない」、まだ調べていない名前は「保存すると分かります」", () => {
    const root = mount(
      [
        { urlPrefix: "https://github.com/a/", service: "", tokenEnv: "TOKEN_A" },
        { urlPrefix: "https://github.com/b/", service: "", tokenEnv: "TOKEN_B" },
        { urlPrefix: "https://github.com/c/", service: "", tokenEnv: "TOKEN_NEW" },
      ],
      {
        entries: [
          { name: "TOKEN_A", present: true },
          { name: "TOKEN_B", present: false },
        ],
      },
    );
    expect(texts(root, ".credential-presence")).toEqual(["ある", "ない", "保存すると分かります"]);
    expect(root.querySelector("#restart-note")?.textContent).toContain(
      "コンテナを起動し直してください",
    );
  });

  it("キーのある案件があれば、_<キー> 付きの名前を行の下に並べる", () => {
    const root = mount(
      [{ urlPrefix: "https://github.com/a/", service: "", tokenEnv: "TOKEN_A" }],
      {
        entries: [
          { name: "TOKEN_A", present: true },
          { name: "TOKEN_A_ACME", present: false },
        ],
      },
      ["ACME"],
    );
    expect(texts(root, ".keyed-name")).toEqual(["TOKEN_A_ACME"]);
    expect(texts(root, ".keyed-presence")).toEqual(["ない"]);
    expect(root.querySelector("#restart-note")).toBeNull();
  });

  it("値を入れる欄はなく、入力欄は URL の頭と環境変数の名前だけ。サービスは空も選べる", () => {
    const root = mount([{ urlPrefix: "", service: "", tokenEnv: "" }], null);
    expect([...root.querySelectorAll("input")].map((i) => i.className)).toEqual([
      "credential-prefix",
      "credential-env",
    ]);
    expect([...root.querySelectorAll("option")].map((o) => o.value)).toEqual([
      "",
      "backlog",
      "github",
      "gitlab",
    ]);
    expect(root.querySelector("input[type='password']")).toBeNull();
  });

  it("足す、消す", async () => {
    const changes: CredentialRow[][] = [];
    const rows = [{ urlPrefix: "https://github.com/a/", service: "", tokenEnv: "TOKEN_A" }];
    const root = mount(rows, null, [], (next) => changes.push(next));
    await act(() => {
      root.querySelector<HTMLButtonElement>("#add-credential")?.click();
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>("[aria-label='割り当て 1 を消す']")?.click();
    });
    expect(changes).toEqual([[...rows, { urlPrefix: "", service: "", tokenEnv: "" }], []]);
  });
});
