import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects, refreshAndRedraw, titles } from "../board-support";
import { closedIssue, issuesOf, openStaleDialog, staleButton } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("delete-stale-tasks/cancel-keeps-everything", () => {
  test("やめるとEscapeでは、削除を始めず、課題は変わらず、元のサービスへも通信せず、起点へフォーカスを戻す", async ({
    page,
    request,
  }) => {
    const project = unique("削除をやめる");
    api = await fakeServices(
      issuesOf("org/cancel", () => [closedIssue("org/cancel", 1, "古い完了", "2020-01-01")]),
    );
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/cancel"] }]);
    await openList(page, project);
    await refreshAndRedraw(page);
    const before = api.count();
    const deletes: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/stale-tasks/delete")) deletes.push(r.url());
    });

    const dialog = await openStaleDialog(page);
    await expect(dialog.getByRole("button", { name: "やめる", exact: true })).toBeFocused();
    await dialog.getByRole("button", { name: "やめる", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(staleButton(page)).toBeFocused();

    await openStaleDialog(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(staleButton(page)).toBeFocused();

    expect(deletes).toEqual([]);
    expect(await titles(page)).toEqual(["古い完了"]);
    expect(api.count()).toBe(before);
  });
});
