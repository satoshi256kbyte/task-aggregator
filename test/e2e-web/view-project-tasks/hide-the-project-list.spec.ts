import { expect, test } from "@playwright/test";
import { openList, putProjects, writeCsv } from "../board-support";

test.describe("view-project-tasks/hide-the-project-list", () => {
  test("案件の一覧を閉じても課題を広く使え、開き直しても閉じたままになる", async ({
    page,
    request,
  }) => {
    const project = "ナビゲーション開閉";
    await putProjects(request, [
      {
        name: project,
        sources: [
          {
            url: "https://example.backlog.com/projects/NAV",
            csv: writeCsv([{ key: "NAV-1", title: "課題" }]),
          },
        ],
      },
    ]);
    await openList(page, project);

    const navigation = page.getByRole("navigation", { name: "案件の一覧" });
    await navigation.getByRole("button", { name: "案件の一覧を閉じる" }).click();
    await expect(navigation.getByRole("button", { name: "案件の一覧を開く" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(navigation.locator("#project-tree")).toHaveCount(0);
    await expect(page.locator(".layout.nav-closed main")).toBeVisible();
    await expect(navigation.getByRole("button", { name: "全部の案件を取り直す" })).toBeVisible();

    await page.reload();
    await expect(navigation.getByRole("button", { name: "案件の一覧を開く" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await navigation.getByRole("button", { name: "案件の一覧を開く" }).click();
    await expect(navigation.locator("#project-tree")).toBeVisible();
  });
});
