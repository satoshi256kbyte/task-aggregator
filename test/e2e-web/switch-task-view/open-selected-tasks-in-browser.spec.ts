import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard } from "../copy-task-links/support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("switch-task-view/open-selected-tasks-in-browser", () => {
  test("選んだ課題の元ページを開き、開けない課題の件数を知らせる", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    // 開いたタブが外のサービスへ通信しないよう、元のページは作り物の空のページで返す
    const opened: string[] = [];
    await context.route(
      (url) => url.hostname === "github.com" || url.hostname === "example.backlog.com",
      (route) => {
        opened.push(route.request().url());
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<title>元のページ</title>",
        });
      },
    );
    const firstPopup = context.waitForEvent("page");
    const secondPopup = context.waitForEvent("page");
    await page.getByRole("checkbox", { name: "見えている課題をすべて選ぶ" }).check();
    await page.getByRole("button", { name: /選んだ課題をブラウザで開く/ }).click();
    await firstPopup;
    await secondPopup;
    await expect
      .poll(() => [...opened].sort())
      .toEqual(
        ["https://example.backlog.com/view/LINK-1", "https://github.com/org/link/issues/1"].sort(),
      );
    const popups = context.pages().filter((popup) => popup !== page);
    expect(popups).toHaveLength(2);
    await expect(page.locator(".copy-note")).toContainText("2件の課題をブラウザーで開きました");
    await expect(page.locator(".copy-note")).toContainText("リンクのない 1件は開いていません");
    for (const popup of popups) await popup.close();
  });
});
