import { expect, test } from "@playwright/test";
import { putProjects } from "../board-support";
import { openSettings, unique } from "../edit-settings/support";
import {
  cleanImports,
  csvPart,
  importsInput,
  openImport,
  startButton,
  taskTitles,
  uniqueHost,
  waitIdle,
} from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/add-project-for-unknown-key", () => {
  test("案件の追加へ進み、URL を直して保存し、戻ると候補に出て、選ぶと取り込まれる", async ({
    page,
    request,
  }) => {
    await putProjects(request, []);
    const name = unique("追加した案件");
    const host = uniqueHost();
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("new.csv", "ADDQ", [1], "新案件")]);
    await startButton(page).click();
    await waitIdle(request);
    const waiting = page.locator("fieldset", { hasText: "new.csv" });
    await waiting.getByRole("radio", { name: "案件の追加へ進む" }).check();
    await page.getByRole("button", { name: "選んで進める" }).click();

    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("button", { name: "保存", exact: true })).toBeVisible();
    const row = page.locator(".project-row").last();
    await expect(row.locator("input.source-url")).toHaveValue("https://<スペース>/projects/ADDQ");
    await expect(page.locator("#banner")).toContainText("新しい行を入れました");
    // 直さないかぎり、保存は断られる
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toContainText("保存できませんでした");

    await row.locator("input.project-name").fill(name);
    await row.locator("input.source-url").fill(`https://${host}/projects/ADDQ`);
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#banner")).toHaveText("保存しました");

    await page.getByRole("link", { name: "CSV の取り込みへ戻る" }).click();
    const back = page.locator("fieldset", { hasText: "new.csv" });
    await expect(back).toContainText(`${name}、${host}、ADDQ`);
    await back.getByRole("radio", { name: new RegExp(host) }).check();
    await page.getByRole("button", { name: "選んで進める" }).click();
    await expect(page.locator("fieldset")).toHaveCount(0);
    expect(await taskTitles(request, name)).toEqual(["新案件 1"]);
  });

  test("設定を保存しないで離れると、新しい行は残らず、CSV は選択待ちのまま残る", async ({
    page,
    request,
  }) => {
    await putProjects(request, []);
    await openImport(page);
    await importsInput(page).setInputFiles([csvPart("keep.csv", "ADDK", [1])]);
    await startButton(page).click();
    await waitIdle(request);
    await page
      .locator("fieldset", { hasText: "keep.csv" })
      .getByRole("radio", { name: "案件の追加へ進む" })
      .check();
    await page.getByRole("button", { name: "選んで進める" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    page.on("dialog", (dialog) => void dialog.accept());
    await openSettings(page);
    await expect(page.locator(".project-row")).toHaveCount(0);
    await openImport(page);
    await expect(page.locator("fieldset", { hasText: "keep.csv" })).toBeVisible();
  });
});
