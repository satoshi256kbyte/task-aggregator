import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  ganttTitles,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const milestone = (days: number) => ({ title: "M", due_on: `${daysFromToday(days)}T00:00:00Z` });

test.describe("switch-task-view/switch-between-gantt-and-list", () => {
  test("開くとガントで、一覧とガントを切り替えても同じ課題が同じ並びで出る。管理ツールへは取りに行かない", async ({
    page,
    request,
  }) => {
    const project = unique("切り替え");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/sw/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/sw", 2, "期限が先", { milestone: milestone(10) }),
            githubIssue("org/sw", 1, "期限が近い", { milestone: milestone(3) }),
          ],
        };
      }
      if (req.url.startsWith("/repos/org/sw/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/sw"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    const views = page.getByRole("group", { name: "見せ方" });
    await expect(views.getByRole("button", { name: "ガント" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await ganttTitles(page)).toEqual(["期限が近い", "期限が先"]);
    await expect(page.locator("table.task-list")).toHaveCount(0);

    const before = api.count();
    await showList(page);
    expect(await titles(page)).toEqual(["期限が近い", "期限が先"]);
    await expect(page.locator(".gantt")).toHaveCount(0);

    await showGantt(page);
    expect(await ganttTitles(page)).toEqual(["期限が近い", "期限が先"]);
    expect(api.count()).toBe(before);
  });
});
