// @vitest-environment jsdom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { SettingsResponse, ValidationIssue } from "../../../../src/core/messages";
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

const initial: SettingsResponse = {
  revision: 3,
  projects: [{ name: "A", key: "bad", sources: ["ftp://x/y"] }],
  credentials: [{ urlPrefix: "https://github.com/a/", tokenEnv: "lower" }],
  members: [],
  milestoneGroups: [],
};
const errors: ValidationIssue[] = [
  { path: "projects[0].key", code: "key-format" },
  { path: "projects[0].sources[0]", code: "url-shape" },
  { path: "credentials[0].tokenEnv", code: "env-format" },
];

async function mountWithErrors(): Promise<HTMLElement> {
  const api: SettingsApi = {
    load: () => Promise.resolve(initial),
    save: () => Promise.resolve({ kind: "invalid", errors }),
    presence: () => Promise.resolve(null),
    assignees: () => Promise.resolve({ people: [] }),
  };
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<SettingsPage api={api} />, host as HTMLElement);
  });
  await act(() => Promise.resolve());
  await act(async () => {
    host?.querySelector<HTMLButtonElement>("#save")?.click();
    await Promise.resolve();
  });
  await act(() => Promise.resolve());
  return host;
}

describe("保存を断られたとき", () => {
  it("理由を項目の横に出し、入力欄と aria-describedby で結び付ける", async () => {
    const root = await mountWithErrors();
    const key = root.querySelector<HTMLInputElement>("input.project-key");
    expect(key?.getAttribute("aria-invalid")).toBe("true");
    const id = key?.getAttribute("aria-describedby") ?? "";
    expect(root.querySelector(`#${id}`)?.textContent).toContain("キーは英大文字");
    const url = root.querySelector<HTMLInputElement>("input.source-url");
    expect(
      root.querySelector(`#${url?.getAttribute("aria-describedby") ?? "x"}`)?.textContent,
    ).toBe("URL の形が正しくありません");
    expect(
      root.querySelector<HTMLInputElement>("input.project-name")?.hasAttribute("aria-invalid"),
    ).toBe(false);
  });

  it("入れた内容は残り、間違いのある表の名前が出る", async () => {
    const root = await mountWithErrors();
    expect(root.querySelector<HTMLInputElement>("input.project-key")?.value).toBe("bad");
    expect(root.querySelector("#issue-tabs")?.textContent).toBe(
      "間違いのある表: 案件、トークンの割り当て",
    );
  });

  it("別のタブの理由も、そのタブを開くと出る", async () => {
    const root = await mountWithErrors();
    await act(() => {
      root.querySelector<HTMLButtonElement>("#tab-credentials")?.click();
    });
    const env = root.querySelector<HTMLInputElement>("input.credential-env");
    expect(
      root.querySelector(`#${env?.getAttribute("aria-describedby") ?? "x"}`)?.textContent,
    ).toContain("環境変数の名前は");
  });
});
