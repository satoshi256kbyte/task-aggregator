import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { ganttTitles, showGantt, titles } from "../board-support";
import { openSearchProject, pickKeyword, startSearchFake } from "./search-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("filter-tasks/apply-to-every-view", () => {
  test("キーワードを選んだまま見せ方を切り替えても、ガント、一覧、バーンダウンが同じキーワードで絞られる。日付の範囲はバーンダウンに効かない", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await openSearchProject(page, request, "どの見せ方でも");
    const before = api.count();
    await pickKeyword(page, "hanako", "担当者: hanako");
    expect(await titles(page)).toEqual(["一覧を速く", "設定を足す"]);

    await showGantt(page);
    expect(await ganttTitles(page)).toEqual(["一覧を速く", "設定を足す"]);

    await page
      .getByRole("group", { name: "見せ方" })
      .getByRole("button", { name: "バーンダウン" })
      .click();
    const chart = page.locator("svg.burndown-chart");
    await expect(chart).toHaveAttribute("aria-label", /総件数 2 件/);
    const label = await chart.getAttribute("aria-label");

    await page.getByRole("button", { name: "次へ", exact: true }).click();
    await expect(chart).toHaveAttribute("aria-label", label ?? "");
    expect(api.count()).toBe(before);
  });
});
