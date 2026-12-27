import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  putProjects,
  refreshAndRedraw,
  titles,
  waitUntilRefreshed,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refetch-all-tasks/refetch-in-background", () => {
  test("全部取り直しも裏で進み、処理中は前の内容のまま見られ、更新と全部取り直しは押せず、終わったら描き直すかを確かめる", async ({
    page,
    request,
  }) => {
    const project = unique("裏の取り直し");
    let delayMs = 0;
    let title = "前の題名";
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/bg/issues?")) {
        return { status: 200, delayMs, body: [githubIssue("org/bg", 1, title)] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/bg"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    delayMs = 2500;
    title = "新しい題名";
    await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "取り直す", exact: true }).click();
    await expect(page.locator(".refreshing")).toHaveText("更新中 0/1");
    await expect(page.getByRole("button", { name: "更新", exact: true })).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "全部の案件を取り直す", exact: true }),
    ).toBeDisabled();
    expect(await titles(page)).toEqual(["前の題名"]);
    await expect(page.locator(".redraw")).toContainText("描き直しますか", { timeout: 20_000 });
    await waitUntilRefreshed(page);
    expect(await titles(page)).toEqual(["新しい題名"]);
  });
});
