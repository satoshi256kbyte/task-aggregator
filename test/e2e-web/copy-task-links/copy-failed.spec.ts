import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/copy-failed", () => {
  test("ブラウザがコピーを受け付けないときは、できなかったことが分かり、選んだ課題と一覧はそのまま残る", async ({
    page,
    context,
    request,
  }) => {
    // ブラウザが書き込みを断る状態を作る(権限の拒否と同じく、writeText が失敗する)
    await page.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
      });
    });
    ({ api } = await prepareBoard(page, context, request));
    await page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" }).check();
    await page.getByRole("button", { name: /選んだ課題のリンクをコピー/ }).click();
    await expect(page.locator(".copy-note")).toContainText("コピーできませんでした");
    await expect(page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" })).toBeChecked();
    await expect(page.locator("table.task-list tbody tr")).toHaveCount(3);
  });
});
