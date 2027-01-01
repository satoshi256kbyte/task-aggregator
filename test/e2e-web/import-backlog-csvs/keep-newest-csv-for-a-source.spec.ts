import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { unique } from "../edit-settings/support";
import { cleanImports, csvPart, postCsvs, taskTitles, uniqueHost, waitIdle } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

// 更新時刻は setInputFiles では変えられないので、サーバーへ直接 multipart を送って確かめる(docs/品質.md)
test.describe("import-backlog-csvs/keep-newest-csv-for-a-source", () => {
  test("同じ取得元へ行く CSV は、新しい1つだけが使われ、もう一方は使わなかったと出る", async ({
    request,
  }) => {
    const project = unique("新しい方");
    await putProjects(request, [
      { name: project, sources: [`https://${uniqueHost()}/projects/NEWA`] },
    ]);
    const res = await postCsvs(request, [
      { part: csvPart("old.csv", "NEWA", [1], "古い"), modified: 1_700_000_000_000 },
      { part: csvPart("new.csv", "NEWA", [2], "新しい"), modified: 1_700_100_000_000 },
    ]);
    expect(res.status()).toBe(202);
    const done = await waitIdle(request);
    expect(done.files.map((f) => [f.name, f.state])).toEqual([
      ["old.csv", "superseded"],
      ["new.csv", "imported"],
    ]);
    expect(await taskTitles(request, project)).toEqual(["新しい 2"]);
  });
});
