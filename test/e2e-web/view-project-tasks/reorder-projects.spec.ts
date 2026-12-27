import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { fakeServices, openBoard, putProjects } from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("view-project-tasks/reorder-projects", () => {
  test("案件の並びをキーボードで変え、設定の画面にも残す", async ({ page, request }) => {
    api = await fakeServices(() => undefined);
    const projects = ["案件A", "案件B", "案件C"];
    await putProjects(
      request,
      projects.map((name) => ({ name, sources: [`https://github.com/example/${name}`] })),
    );
    await openBoard(page, "案件A");
    const navigation = page.getByRole("navigation", { name: "案件の一覧" });
    const moveUp = navigation.getByRole("button", { name: "案件Bを上へ" });
    await moveUp.focus();
    await page.keyboard.press("Enter");
    await expect(navigation.locator(".project-tree-heading > a")).toHaveText([
      "案件B",
      "案件A",
      "案件C",
    ]);
    await expect(navigation.getByRole("button", { name: "案件Bを下へ" })).toBeFocused();
    expect(api.count()).toBe(0);

    await page.reload();
    await expect(navigation.locator(".project-tree-heading > a")).toHaveText([
      "案件B",
      "案件A",
      "案件C",
    ]);
    await page.goto("/settings");
    await page.getByRole("heading", { name: "案件" }).waitFor();
    expect(
      await page
        .locator(".project-name")
        .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)),
    ).toEqual(["案件B", "案件A", "案件C"]);
    expect(api.count()).toBe(0);
  });
});
