import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard, readClipboard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/skip-tasks-without-link", () => {
  test("元のページを開けない課題は、行のコピーが出ず、まとめてのコピーでは飛ばされ、飛ばした件数が分かる", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    await expect(
      page.getByRole("button", { name: "「開けない課題」のリンクをコピー" }),
    ).toHaveCount(0);
    await page.getByRole("checkbox", { name: "「開けない課題」を選ぶ" }).check();
    await page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" }).check();
    await page.getByRole("button", { name: /選んだ課題のリンクをコピー/ }).click();
    await expect(page.locator(".copy-note")).toHaveText(
      "1件のリンクをコピーしました。リンクのない 1件は入れていません",
    );
    const text = await readClipboard(page);
    expect(text).toBe("- [\\[至急\\] 1件目](https://github.com/org/link/issues/1)");
    expect(text).not.toContain("evil.example");
  });
});
