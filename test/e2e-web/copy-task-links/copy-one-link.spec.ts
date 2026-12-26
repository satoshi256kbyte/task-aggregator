import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard, readClipboard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/copy-one-link", () => {
  test("行のリンクのコピーで、[題名](URL) の1行がコピーされ、知らせが出る", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    await page.getByRole("button", { name: "「[至急] 1件目」のリンクをコピー" }).click();
    await expect(page.locator(".copy-note")).toHaveText("リンクをコピーしました");
    expect(await readClipboard(page)).toBe(
      "[\\[至急\\] 1件目](https://github.com/org/link/issues/1)",
    );
  });
});
