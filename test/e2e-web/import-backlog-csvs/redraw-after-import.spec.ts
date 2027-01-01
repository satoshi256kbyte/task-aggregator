import { expect, test } from "@playwright/test";
import { openList, putProjects, titles } from "../board-support";
import { unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  startButton,
  uniqueHost,
  waitFinished,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/redraw-after-import", () => {
  test("ほかのタブで取り込みが終わると、課題の画面が描き直すかを確かめ、描き直すと新しい内容が出る", async ({
    page,
    request,
    context,
  }) => {
    const project = unique("描き直す");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/REDR`] },
    ]);
    await openList(page, project);
    await expect.poll(() => titles(page)).toEqual([]);

    const importer = await context.newPage();
    await openImport(importer);
    await importsInput(importer).setInputFiles([csvPart("r.csv", "REDR", [1], "取り込んだ")]);
    await startButton(importer).click();
    await waitFinished(importer);
    await importer.close();

    // 課題の画面へ戻ったとき、取り込みが終わったことを確かめる
    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
    });
    const prompt = page.locator(".redraw");
    await expect(prompt).toContainText("新しい内容があります");
    await prompt.getByRole("button", { name: "描き直す" }).click();
    await expect.poll(() => titles(page)).toEqual(["取り込んだ 1"]);
    await expect(page.locator(".redraw")).toHaveCount(0);
  });
});
