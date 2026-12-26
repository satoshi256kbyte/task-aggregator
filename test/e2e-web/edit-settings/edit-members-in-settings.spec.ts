import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
} from "../board-support";
import { openSettings, unique } from "./support";

// edit-settings/edit-members-in-settings: 担当者の対応表に1人足して保存すると、対応表が書かれる。
// ほかの人と名前が重なるときは、何も書かれず、その名前の横に理由が出る。外部サービスの API は使わない。
// 対応表を直すと、取り直さずに、課題の画面の担当が同じ名前にまとまる。
test.describe("edit-settings/edit-members-in-settings", () => {
  test("1人足して保存すると書かれる。名前が重なると何も書かれず、横に理由が出る", async ({
    page,
    request,
  }) => {
    const name = unique("山田");
    await openSettings(page);
    await page.getByRole("tab", { name: "担当者の対応表" }).click();

    const start = await page.locator(".member-row").count();
    await page.getByRole("button", { name: "担当者を足す" }).click();
    const row = page.locator(".member-row").nth(start);
    await row.locator("input.member-name").fill(name);
    await row.locator("input.member-account").fill("taro");
    await row.getByRole("button", { name: /表記を足す/ }).click();
    await row.locator("input.member-account").nth(1).fill("t-yamada");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");
    const saved = (await (await request.get("/api/settings")).json()) as { members: unknown[] };
    expect(saved.members).toContainEqual({ name, accounts: ["taro", "t-yamada"] });

    await page.getByRole("button", { name: "担当者を足す" }).click();
    const duplicate = page.locator(".member-row").nth(start + 1);
    await duplicate.locator("input.member-name").fill(name);
    await duplicate.locator("input.member-account").fill("other");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toContainText("保存できませんでした");
    await expect(duplicate.locator("input.member-name")).toHaveAttribute("aria-invalid", "true");
    await expect(duplicate.locator(".field-issue")).toContainText("名前が重なっています");
    expect(await (await request.get("/api/settings")).json()).toEqual(saved);
  });

  test("対応表を保存すると、取り直さずに、課題の画面の表記の違う担当が同じ名前にまとまる", async ({
    page,
    request,
  }) => {
    const project = unique("名寄せ");
    const name = unique("山田 太郎");
    const api: FakeApi = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/members/issues?")) {
        return {
          status: 200,
          body: [
            githubIssue("org/members", 1, "taro の課題", { assignees: [{ login: "taro" }] }),
            githubIssue("org/members", 2, "t-yamada の課題", {
              assignees: [{ login: "t-yamada" }],
            }),
          ],
        };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    try {
      await putProjects(request, [{ name: project, sources: ["https://github.com/org/members"] }]);
      await openBoard(page, project);
      await refreshAndRedraw(page);
      const assignees = page.locator("table.task-list tbody tr td:nth-child(6)");
      expect((await assignees.allTextContents()).sort()).toEqual(["t-yamada", "taro"]);

      await openSettings(page);
      await page.getByRole("tab", { name: "担当者の対応表" }).click();
      await page.getByRole("button", { name: "担当者を足す" }).click();
      const row = page.locator(".member-row").last();
      await row.locator("input.member-name").fill(name);
      await row.locator("input.member-account").fill("taro");
      await row.getByRole("button", { name: /表記を足す/ }).click();
      await row.locator("input.member-account").nth(1).fill("t-yamada");
      await page.getByRole("button", { name: "保存", exact: true }).click();
      await expect(page.locator("#banner")).toHaveText("保存しました");

      const before = api.count();
      await openBoard(page, project);
      expect(await assignees.allTextContents()).toEqual([name, name]);
      expect(api.count()).toBe(before);
    } finally {
      await api.close();
    }
  });
});
