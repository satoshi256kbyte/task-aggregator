import { expect, test } from "@playwright/test";
import { collectOutside } from "../edit-settings/support";
import { cleanImports, csvPart, importsInput, startButton } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/add-csvs-by-picking", () => {
  test("ナビゲーションから画面を開き、選んだ CSV が一覧に並び、外せる。始めるまで何も送らない", async ({
    page,
    baseURL,
  }) => {
    const outside = collectOutside(page, baseURL ?? "");
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") posts.push(request.url());
    });
    await page.goto("/");
    await page.getByRole("link", { name: "CSV の取り込み", exact: true }).click();
    await expect(page).toHaveURL(/\/csv-import$/);
    const heading = page.getByRole("heading", { level: 2, name: "CSV の取り込み" });
    await expect(heading).toBeVisible();

    await importsInput(page).setInputFiles([
      csvPart("a.csv", "PICKA", [1]),
      csvPart("b.csv", "PICKB", [1, 2]),
    ]);
    const items = page.locator(".csv-picked li");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("a.csv");
    await expect(items.first()).toContainText("B");

    await page.getByRole("button", { name: "a.csv を外す" }).click();
    await expect(items).toHaveCount(1);
    await importsInput(page).setInputFiles([csvPart("a.csv", "PICKA", [1])]);
    await expect(items).toHaveCount(2);
    // 同じ名前と大きさと更新時刻のものは1つにまとまる
    await importsInput(page).setInputFiles([csvPart("a.csv", "PICKA", [1])]);
    await expect(items.filter({ hasText: "a.csv" })).toHaveCount(1);
    await expect(startButton(page)).toBeEnabled();

    // すでに開いていれば、新しく開かず、その画面が前に出る
    await page.getByRole("link", { name: "CSV の取り込み", exact: true }).click();
    await expect(page).toHaveURL(/\/csv-import$/);
    await expect(items).toHaveCount(2);
    expect(posts).toEqual([]);
    expect(outside).toEqual([]);
  });
});
