import { expect, test } from "@playwright/test";
import { APP_PORT } from "../env";

// foundation/open-the-shell: コンテナで動く Web アプリの画面の枠が、同じホストの2つの名前で開く。
// 外部サービスの API は使わない。ビルドしたサーバーを、空の DB で起動して確かめる。
test.describe("foundation/open-the-shell", () => {
  for (const host of ["127.0.0.1", "localhost"]) {
    test(`${host} で開くと、ナビゲーションと、案件がないことを伝える文が出る`, async ({ page }) => {
      const origin = `http://${host}:${String(APP_PORT)}`;
      const outside: string[] = [];
      page.on("request", (request) => {
        if (!request.url().startsWith(origin) && !request.url().startsWith("data:")) {
          outside.push(request.url());
        }
      });

      await page.goto(`${origin}/`);

      await expect(page.getByRole("navigation", { name: "案件の一覧" })).toBeVisible();
      await expect(page.getByText("案件がまだありません。")).toBeVisible();
      await expect(page.getByRole("main")).toContainText("案件を選ぶと、課題がここに出ます。");
      expect(outside).toEqual([]);
    });
  }
});
