import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("open-original-task/open-a-task-in-its-service", () => {
  test("題名を選ぶと、元のサービスの課題のページが新しいタブで開く。取得元と違うホストの URL はリンクにならない", async ({
    page,
    context,
    request,
  }) => {
    const project = unique("元の課題");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/open/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/open", 1, "開ける課題"),
            githubIssue("org/open", 2, "開けない課題", {
              html_url: "https://evil.example/org/open/issues/2",
            }),
          ],
        };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    // 本物の GitHub へは出ない。新しいタブの行き先だけを、作り物のページで受ける
    await context.route("https://github.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>元の課題</title>" }),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/open"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    const table = page.locator("table.task-list");
    await expect(table.getByRole("link", { name: "開けない課題" })).toHaveCount(0);
    await expect(table.getByText("開けない課題")).toBeVisible();

    const link = table.getByRole("link", { name: "開ける課題" });
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    const [opened] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await opened.waitForLoadState();
    expect(opened.url()).toBe("https://github.com/org/open/issues/1");
    // 元のタブは課題の画面のまま
    await expect(page.getByRole("heading", { level: 2, name: project })).toBeVisible();
    await opened.close();
  });
});
