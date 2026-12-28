import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { showList } from "../board-support";
import { prepareBoard, readClipboard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/drop-hidden-selection", () => {
  test("絞り込みを変えて見えなくなった課題は選択から外れ、見えている課題は選ばれたまま。開き直すと選択はなくなる", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    await page.getByRole("checkbox", { name: "見えている課題をすべて選ぶ" }).check();
    await page.getByRole("button", { name: "Backlog", exact: true }).click();
    await page.getByRole("button", { name: "Backlog", exact: true }).click();
    await expect(
      page.getByRole("checkbox", { name: "「Backlog の課題」を選ぶ" }),
    ).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" })).toBeChecked();
    await page.getByRole("button", { name: /選んだ課題のリンクをコピー/ }).click();
    expect(await readClipboard(page)).not.toContain("Backlog の課題");

    await page.reload();
    await showList(page);
    await expect(page.getByRole("checkbox", { name: "「[至急] 1件目」を選ぶ" })).not.toBeChecked();
  });
});
