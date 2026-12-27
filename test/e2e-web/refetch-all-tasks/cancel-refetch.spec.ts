import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { fakeServices, openList, putProjects } from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refetch-all-tasks/cancel-refetch", () => {
  test("やめるとEscapeでは取り直しを始めず、起点へフォーカスを戻す", async ({ page, request }) => {
    const project = unique("取り直しを取り消す");
    api = await fakeServices(() => ({ status: 200, body: [] }));
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/cancel"] }]);
    await openList(page, project);

    const trigger = page.getByRole("button", { name: "全部の案件を取り直す", exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "やめる", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(api.requests).toHaveLength(0);

    await trigger.click();
    await expect(dialog.getByRole("button", { name: "やめる", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(api.requests).toHaveLength(0);
  });
});
