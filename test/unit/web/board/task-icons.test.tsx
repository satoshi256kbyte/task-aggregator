// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import type { BoardTask } from "../../../../src/core/messages";
import { TaskIcons } from "../../../../src/web/board/TaskIcons";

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

async function mount(task: Pick<BoardTask, "service" | "kind">) {
  host = document.createElement("div");
  document.body.append(host);
  await act(() => {
    render(<TaskIcons task={task} />, host as HTMLElement);
  });
  return host;
}

const icons = (root: HTMLElement) =>
  [...root.querySelectorAll("[role='img']")].map((icon) => ({
    className: icon.className,
    title: icon.getAttribute("title"),
    label: icon.getAttribute("aria-label"),
    text: icon.textContent,
  }));

describe("サービスと種類のアイコン(docs/画面構成.md「課題の画面」)", () => {
  it("2つの印に、サービスと種類の名前を title と aria-label で付ける", async () => {
    const root = await mount({ service: "github", kind: "pull_request" });
    expect(icons(root)).toEqual([
      {
        className: "icon-service github",
        title: "GitHub のプルリクエスト",
        label: "GitHub のプルリクエスト",
        text: "",
      },
      {
        className: "icon-kind git-pull-request",
        title: "GitHub のプルリクエスト",
        label: "GitHub のプルリクエスト",
        text: "",
      },
    ]);
  });

  it("GitLab のマージリクエストと課題", async () => {
    const mr = await mount({ service: "gitlab", kind: "merge_request" });
    expect(icons(mr).map((i) => [i.className, i.label])).toEqual([
      ["icon-service gitlab", "GitLab のマージリクエスト"],
      ["icon-kind git-pull-request", "GitLab のマージリクエスト"],
    ]);
    await act(() => {
      render(null, mr);
    });
    mr.remove();
    const issue = await mount({ service: "gitlab", kind: "issue" });
    expect(icons(issue)[1]?.className).toBe("icon-kind issues");
  });

  it("Backlog はロゴを使わず、文字の「Backlog」を出す", async () => {
    const root = await mount({ service: "backlog", kind: "issue" });
    expect(icons(root)[0]).toEqual({
      className: "icon-service backlog",
      title: "Backlog の課題",
      label: "Backlog の課題",
      text: "Backlog",
    });
  });

  it("CSS は、同梱のアイコンのファイルを使い、GitHub は暗いテーマで白の版にする", () => {
    const css = readFileSync(join(process.cwd(), "src/web/styles.css"), "utf8");
    expect(css).toContain('url("../../media/icons/github-light.svg")');
    expect(css).toContain('url("../../media/icons/github-dark.svg")');
    expect(css).toContain('url("../../media/icons/gitlab.svg")');
    expect(css).toContain('url("../../media/icons/issues.svg")');
    expect(css).toContain('url("../../media/icons/git-pull-request.svg")');
    // 外から読み込まない
    expect(css).not.toMatch(/url\(["']?https?:/);
  });
});
