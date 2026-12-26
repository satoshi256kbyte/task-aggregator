import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import { putProjects } from "../board-support";
import { DATA_DIR_ENV } from "../env";

test.describe("view-project-tasks/view-a-project-without-connections", () => {
  test("取得元のない案件は一覧に出ず、どの案件の取得元が足りないかが伝わり、ほかの案件は出る", async ({
    page,
    request,
  }) => {
    const ok = unique("取得元あり");
    const empty = unique("取得元なし");
    await putProjects(request, [{ name: ok, sources: ["https://github.com/org/front"] }]);
    // 画面からは保存できないので、DB を直接書き換えたときの見え方を確かめる
    const db = new Database(join(process.env[DATA_DIR_ENV] ?? "", "app.db"));
    db.prepare("INSERT INTO projects (position, name) VALUES (99, ?)").run(empty);
    db.close();

    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "案件の一覧" });
    await expect(nav.getByRole("link", { name: ok, exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: empty, exact: true })).toHaveCount(0);
    await expect(nav.getByRole("status")).toContainText(empty);
  });
});
