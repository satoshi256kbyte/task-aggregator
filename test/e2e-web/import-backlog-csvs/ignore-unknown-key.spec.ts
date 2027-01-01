import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  resultRow,
  startButton,
  taskTitles,
  uniqueHost,
  waitIdle,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/ignore-unknown-key", () => {
  test("当てはまる取得元がない CSV は、取り込まないを選ぶと捨てられ、ほかは進む", async ({
    page,
    request,
  }) => {
    const project = unique("取り込まない");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/IGNA`] },
    ]);
    await openImport(page);
    await importsInput(page).setInputFiles([
      csvPart("known.csv", "IGNA", [1], "進む"),
      csvPart("unknown.csv", "IGNZ", [1]),
    ]);
    await startButton(page).click();
    await waitIdle(request);
    const waiting = page.locator("fieldset", { hasText: "unknown.csv" });
    await expect(waiting.getByRole("radio")).toHaveCount(2);
    await waiting.getByRole("radio", { name: "取り込まない" }).check();
    await page.getByRole("button", { name: "選んで進める" }).click();
    await expect(resultRow(page, "unknown.csv")).toContainText("取り込まない");
    await expect(resultRow(page, "known.csv")).toContainText("取り込み済み");
    expect(await taskTitles(request, project)).toEqual(["進む 1"]);
  });
});
