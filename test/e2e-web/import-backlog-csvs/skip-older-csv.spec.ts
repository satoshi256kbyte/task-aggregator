import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import { cleanImports, csvPart, postCsvs, taskTitles, uniqueHost, waitIdle } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/skip-older-csv", () => {
  test("控えより古い CSV は取り込まず、それでも取り込むを選ぶと取り込まれる", async ({
    request,
  }) => {
    const project = unique("古い CSV");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/OLDA`] },
    ]);
    await postCsvs(request, [
      { part: csvPart("new.csv", "OLDA", [1], "新"), modified: 1_700_100_000_000 },
    ]);
    await waitIdle(request);
    await request.delete("/api/csv-imports", { data: {} });

    await postCsvs(request, [
      { part: csvPart("old.csv", "OLDA", [2], "古"), modified: 1_700_000_000_000 },
    ]);
    const skipped = await waitIdle(request);
    expect(skipped.files[0]).toMatchObject({ state: "older", forceable: true });
    expect(await taskTitles(request, project)).toEqual(["新 1"]);

    const forced = await request.post("/api/csv-imports/decisions", {
      data: { decisions: [{ index: 0, action: "force" }] },
    });
    expect(forced.status()).toBe(200);
    expect(await taskTitles(request, project)).toEqual(["古 2"]);
    const after = await waitIdle(request);
    expect(after.files[0]?.state).toBe("imported");
  });

  test("結果の行に、控えの方が新しいことと、それでも取り込む操作が出る", async ({
    page,
    request,
  }) => {
    const project = unique("古い CSV 画面");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/OLDB`] },
    ]);
    await postCsvs(request, [
      { part: csvPart("new.csv", "OLDB", [1], "新"), modified: 1_700_100_000_000 },
    ]);
    await waitIdle(request);
    await request.delete("/api/csv-imports", { data: {} });
    await postCsvs(request, [
      { part: csvPart("old.csv", "OLDB", [2], "古"), modified: 1_700_000_000_000 },
    ]);
    await waitIdle(request);
    await page.goto("/csv-import");
    const row = page.locator(".csv-results tbody tr", { hasText: "old.csv" });
    await expect(row).toContainText("控えの方が新しい");
    await row.getByRole("button", { name: "old.csv をそれでも取り込む" }).click();
    await expect(row).toContainText("取り込み済み");
  });
});
