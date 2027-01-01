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
  waitFinished,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/keep-going-when-one-csv-fails", () => {
  test("形の違う CSV だけが失敗になり、理由が出て、ほかは取り込まれる。中身は出ない", async ({
    page,
    request,
  }) => {
    const project = unique("1つ失敗");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/FAILA`] },
    ]);
    await openImport(page);
    await importsInput(page).setInputFiles([
      { name: "shape.csv", mimeType: "text/csv", buffer: Buffer.from("秘密の列,b\n秘密の値,2\n") },
      csvPart("good.csv", "FAILA", [1], "良い"),
    ]);
    await startButton(page).click();
    await waitFinished(page);
    await expect(resultRow(page, "shape.csv")).toContainText("失敗");
    await expect(resultRow(page, "shape.csv")).toContainText("形が違います");
    await expect(resultRow(page, "good.csv")).toContainText("取り込み済み");
    await expect(page.locator("main")).not.toContainText("秘密の値");
    expect(await taskTitles(request, project)).toEqual(["良い 1"]);
  });
});
