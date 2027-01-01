import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { fakeServices, openList, putProjects, waitUntilRefreshed } from "../board-support";
import { unique } from "../edit-settings/support";
import { closedIssue, issuesOf } from "../delete-stale-tasks/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  postCsvs,
  startButton,
  uniqueHost,
} from "./support";

let api: FakeApi;
test.afterEach(async ({ request }) => {
  await api.close();
  await cleanImports(request);
});

test.describe("import-backlog-csvs/refuse-import-while-refreshing", () => {
  test("更新の途中は取り込みを始められず、一覧は残り、終わったあとで始められる", async ({
    page,
    request,
  }) => {
    const project = unique("更新中は取り込まない");
    const handler = issuesOf("org/busy", () => [closedIssue("org/busy", 1, "課題", "2020-01-01")]);
    api = await fakeServices((req) => {
      const res = handler(req);
      return res === undefined ? undefined : { ...res, delayMs: 2500 };
    });
    await putProjects(request, [
      {
        name: project,
        sources: ["https://github.com/org/busy", `https://${uniqueHost()}/projects/BUSY`],
      },
    ]);
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("a.csv", "BUSY", [1])]);

    const started = await request.post("/api/refresh", { data: { project } });
    expect(started.status()).toBe(202);
    const direct = await postCsvs(request, [
      { part: csvPart("a.csv", "BUSY", [1]), modified: 1_700_000_000_000 },
    ]);
    expect(direct.status()).toBe(409);

    await startButton(page).click();
    await expect(page.getByRole("alert")).toContainText("進んでいるか");
    await expect(page.locator(".csv-picked li")).toHaveCount(1);

    await openList(page, project);
    await waitUntilRefreshed(page);
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("a.csv", "BUSY", [1])]);
    await startButton(page).click();
    await expect(page.locator(".csv-progress")).toBeVisible();
  });
});
