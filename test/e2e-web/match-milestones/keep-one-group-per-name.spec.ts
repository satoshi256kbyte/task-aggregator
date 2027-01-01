import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { openSettings } from "../edit-settings/support";
import { groupRows, openMilestoneProject, startMilestoneFake } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにする
test.describe("match-milestones/keep-one-group-per-name", () => {
  test("すでに別の組に入っているマイルストーンを新しい組に書いて保存すると、保存を断り、重なった名前を示す。設定は変わらない", async ({
    page,
    request,
  }) => {
    api = await startMilestoneFake();
    await openMilestoneProject(page, request, "重なる組", [
      { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
    ]);
    const settingsBefore = (await (await request.get("/api/settings")).json()) as unknown;

    await openSettings(page);
    await page.getByRole("tab", { name: "マイルストーンの組" }).click();
    await page.getByRole("button", { name: "組を足す" }).click();
    await page
      .getByRole("textbox", { name: "マイルストーンの組 2 の題", exact: true })
      .fill("重なる組");
    await page
      .getByRole("textbox", { name: "マイルストーンの組 2 の名前 1", exact: true })
      .fill("release-1.2");
    await page
      .getByRole("textbox", { name: "マイルストーンの組 2 の名前 2", exact: true })
      .fill("v2.0");
    await page.getByRole("button", { name: "保存", exact: true }).click();

    const duplicated = page.getByRole("textbox", {
      name: "マイルストーンの組 2 の名前 1",
      exact: true,
    });
    await expect(duplicated).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#issue-milestoneGroups-1-milestones-0")).toHaveText(
      "この名前は、ほかの組か、この組の中にもあります",
    );
    await expect(
      page.getByRole("textbox", { name: "マイルストーンの組 2 の名前 2", exact: true }),
    ).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#banner")).not.toHaveText("保存しました");
    expect(await groupRows(page)).toHaveLength(2);
    expect(await (await request.get("/api/settings")).json()).toEqual(settingsBefore);
  });
});
