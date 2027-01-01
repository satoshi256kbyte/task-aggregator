import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects } from "../board-support";
import { openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/explain-effects", () => {
  test("確かめの画面に、消したあとの影響の4つが出る", async ({ page, request }) => {
    const project = unique("影響を伝える");
    api = await fakeServices(() => undefined);
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/effects"] }]);
    await openList(page, project);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText(
      "消すのは手元の控えだけで、元のサービスの課題は消えません。",
    );
    await expect(dialog).toContainText(
      "消した課題は、バーンダウンチャートの総件数と過去の線から外れます。",
    );
    await expect(dialog).toContainText(
      "元のサービスで変わった課題は、次の更新で戻ります。全部取り直すと、消した課題も戻ります。",
    );
    await expect(dialog).toContainText("Backlog の CSV の取得元は、対象にしません。");
  });
});
