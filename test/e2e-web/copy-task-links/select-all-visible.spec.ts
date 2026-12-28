import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { prepareBoard } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("copy-task-links/select-all-visible", () => {
  test("見えている課題をすべて選ぶと、サービスの印で見えている課題だけが選ばれ、もう一度押すと外れる", async ({
    page,
    context,
    request,
  }) => {
    ({ api } = await prepareBoard(page, context, request));
    await page.getByRole("button", { name: "Backlog", exact: true }).click();
    await page.getByRole("checkbox", { name: "見えている課題をすべて選ぶ" }).check();
    await expect(page.getByRole("button", { name: /選んだ課題のリンクをコピー/ })).toHaveText(
      "選んだ課題のリンクをコピー(2件)",
    );
    await page.getByRole("checkbox", { name: "見えている課題をすべて選ぶ" }).uncheck();
    await expect(page.getByRole("button", { name: /選んだ課題のリンクをコピー/ })).toHaveText(
      "選んだ課題のリンクをコピー(0件)",
    );
  });
});
