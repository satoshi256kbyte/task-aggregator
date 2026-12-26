import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard, readClipboard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/copy-selected-links", () => {
  test("選んだ課題のリンクが、一覧に見えている順の箇条書きでコピーされ、件数が分かる", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    const copy = page.getByRole("button", { name: /選んだ課題のリンクをコピー/ });
    await expect(copy).toBeDisabled();
    // 選んだ順ではなく、一覧の順になる
    await page.getByRole("checkbox", { name: "「Backlog の課題」を選ぶ" }).check();
    await page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" }).check();
    await expect(copy).toHaveText("選んだ課題のリンクをコピー(2件)");
    await copy.click();
    await expect(page.locator(".copy-note")).toHaveText("2件のリンクをコピーしました");
    expect(await readClipboard(page)).toBe(
      "- [Backlog の課題](https://example.backlog.com/view/LINK-1)\n- [\\[至急\\] 1件目](https://github.com/org/link/issues/1)",
    );
  });
});
