import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, issuesOf, openStaleDialog } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/ask-again-when-count-changed", () => {
  test("確かめたあとに対象の件数が変わると、消さずに新しい件数を出し、確かめ直してから消せる", async ({
    page,
    request,
  }) => {
    const project = unique("件数が変わる");
    let more = false;
    api = await fakeServices(
      issuesOf("org/changed", () =>
        more
          ? [closedIssue("org/changed", 2, "あとから来た古い完了", "2020-01-01")]
          : [closedIssue("org/changed", 1, "古い完了", "2020-01-01")],
      ),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/changed"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const dialog = await openStaleDialog(page);
    await expect(dialog).toContainText("合計: 1件");

    // 別のタブの更新の代わりに、API で更新を始めて終わらせる
    more = true;
    const started = await request.post("/api/refresh", { data: { project } });
    expect(started.status()).toBe(202);
    await expect
      .poll(
        async () =>
          ((await (await request.get("/api/refresh")).json()) as { running: boolean }).running,
      )
      .toBe(false);

    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(dialog).toContainText("対象の件数が変わりました");
    await expect(dialog).toContainText("合計: 2件");
    const state = (await (
      await request.get(`/api/state?project=${encodeURIComponent(project)}`)
    ).json()) as { tasks: unknown[] };
    expect(state.tasks).toHaveLength(2);

    await dialog.getByRole("button", { name: "削除する", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => titles(page)).toEqual([]);
  });
});
