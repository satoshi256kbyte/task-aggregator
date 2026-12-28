import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { openList, putProjects, refreshAndRedraw, showList, titles } from "../board-support";
import { REPO, startPullRequestFake } from "./pull-request-fixtures";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/filter-and-sort-by-pull-request-states", () => {
  test("札で絞ると選んだ札のどれかを持つ PR だけが出て、札の順にすると困っているものが上に来る。取りに行かず、開き直すと戻る", async ({
    page,
    request,
  }) => {
    const project = unique("札で絞る");
    api = await startPullRequestFake();
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const before = api.count();

    const filter = page.getByRole("group", { name: "札で絞る" });
    const tagButton = (name: string) =>
      filter.locator("button", { has: page.locator(".tag-name", { hasText: name }) });
    await expect(tagButton("承認済み").locator(".tag-count")).toHaveText("1");
    await expect(tagButton("下書き").locator(".tag-count")).toHaveText("1");

    await tagButton("競合").click();
    await expect(tagButton("競合")).toHaveAttribute("aria-pressed", "true");
    expect(await titles(page)).toEqual(["困っている PR"]);
    await tagButton("不明").click();
    expect((await titles(page)).sort()).toEqual(["困っている PR", "読めなかった PR"].sort());
    // 札を選んでも、ほかの札の数は変えない
    await expect(tagButton("承認済み").locator(".tag-count")).toHaveText("1");

    await tagButton("競合").click();
    await tagButton("不明").click();
    await page.getByRole("button", { name: "状態を昇順に並べる" }).click();
    expect(await titles(page)).toEqual([
      "読めなかった PR",
      "下書きの PR",
      "承認済みの PR",
      "課題",
      "困っている PR",
      "マージ済みの PR",
    ]);
    expect(api.count()).toBe(before);

    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    await expect(
      page.locator('thead th[aria-sort="none"] button', { hasText: "状態" }),
    ).toHaveCount(1);
    expect(await titles(page)).toHaveLength(6);
    await expect(page.locator(".tag-filter button[aria-pressed='true']")).toHaveCount(0);
  });
});
