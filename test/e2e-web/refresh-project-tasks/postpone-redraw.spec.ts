import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openList,
  showList,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/postpone-redraw", () => {
  test("あとでを選ぶと前の内容のまま上の帯に描き直すが残り、開き直すと新しい内容が出る", async ({
    page,
    request,
  }) => {
    const project = unique("あとで");
    let title = "前の題名";
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/later/issues?")) {
        return { status: 200, body: [githubIssue("org/later", 1, title)] };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/later"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    title = "新しい題名";
    await page.getByRole("button", { name: "更新", exact: true }).click();
    await page.locator(".refreshing").waitFor();
    await page
      .locator(".redraw")
      .getByRole("button", { name: "あとで" })
      .click({ timeout: 20_000 });
    expect(await titles(page)).toEqual(["前の題名"]);
    await expect(
      page.locator(".redraw-later").getByRole("button", { name: "描き直す" }),
    ).toBeVisible();

    await page.reload();
    await page.getByRole("heading", { level: 2, name: project }).waitFor();
    await showList(page);
    expect(await titles(page)).toEqual(["新しい題名"]);
  });
});
