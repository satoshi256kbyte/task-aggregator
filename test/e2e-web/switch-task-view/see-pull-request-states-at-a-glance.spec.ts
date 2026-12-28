import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { openList, putProjects, refreshAndRedraw, showGantt } from "../board-support";
import { REPO, startPullRequestFake } from "./pull-request-fixtures";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/see-pull-request-states-at-a-glance", () => {
  test("一覧の行で、サービスと種類と、開いている PR の下書き、承認、CI、競合、不明の札が分かる。マージ済みには札を出さない", async ({
    page,
    request,
  }) => {
    const project = unique("札");
    api = await startPullRequestFake();
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const row = (title: string) =>
      page
        .locator("table.task-list tbody tr")
        .filter({ has: page.locator("td:nth-child(3) .task-title", { hasText: title }) });
    const tags = (title: string) => row(title).locator(".tag");
    // サービスと種類はアイコンで分かり、重ねると名前が出る
    const icons = (title: string) => row(title).locator("[role='img']");
    await expect(icons("課題")).toHaveCount(2);
    await expect(icons("課題").nth(0)).toHaveAttribute("title", "GitHub の課題");
    await expect(icons("下書きの PR").nth(1)).toHaveAttribute(
      "aria-label",
      "GitHub のプルリクエスト",
    );
    await expect(icons("下書きの PR").nth(1)).toHaveClass("icon-kind git-pull-request");
    // ロゴは同梱のファイルを同一オリジンから読む。サーバーは SVG として返す
    const logo = await icons("課題")
      .nth(0)
      .evaluate((el) => getComputedStyle(el).backgroundImage);
    const url = /url\("?([^")]+)"?\)/.exec(logo)?.[1] ?? "";
    expect(new URL(url).origin).toBe(new URL(page.url()).origin);
    const svg = await request.get(url);
    expect(svg.status()).toBe(200);
    expect(svg.headers()["content-type"]).toContain("image/svg+xml");
    await expect(tags("課題")).toHaveCount(0);
    await expect(tags("下書きの PR")).toHaveText(["下書き", "未承認"]);
    await expect(tags("承認済みの PR")).toHaveText(["承認済み", "CI ✓"]);
    await expect(tags("困っている PR")).toHaveText(["要修正", "CI ✗", "競合"]);
    await expect(tags("読めなかった PR")).toHaveText(["不明"]);
    await expect(tags("マージ済みの PR")).toHaveCount(0);
    await expect(row("マージ済みの PR").locator("td").nth(4)).toHaveText("マージ済み");

    // ガントの枝の行では、困っている札から2つまでと「+n」。全部は読み上げの名前で分かる
    await showGantt(page);
    const badges = page.locator(".gantt-branch .branch-badges");
    await expect(badges.locator(".tag")).toHaveText(["競合", "CI ✗", "+1"]);
    await expect(badges).toHaveAttribute("aria-label", "競合、CI ✗、要修正");
  });
});
