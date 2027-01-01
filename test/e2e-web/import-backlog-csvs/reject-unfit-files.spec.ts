import { expect, test } from "@playwright/test";
import { cleanImports, csvPart, importsInput, openImport, startButton } from "./support";

test.afterEach(async ({ request }) => {
  await cleanImports(request);
});

test.describe("import-backlog-csvs/reject-unfit-files", () => {
  test("CSV でないものと大きすぎるものは、名前と理由を伝えて一覧に入れず、合うものは残る", async ({
    page,
  }) => {
    await openImport(page);
    await importsInput(page).setInputFiles([
      { name: "memo.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
      { name: "big.csv", mimeType: "text/csv", buffer: Buffer.alloc(10 * 1024 * 1024 + 1, "a") },
      csvPart("ok.csv", "REJOK", [1]),
    ]);
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("memo.txt: CSV ではありません");
    await expect(alert).toContainText("big.csv: 大きすぎます");
    await expect(page.locator(".csv-picked li")).toHaveCount(1);
    await expect(page.locator(".csv-picked li")).toContainText("ok.csv");
    await expect(startButton(page)).toBeEnabled();
  });

  test("サーバーも同じ検査をして、始めずに 422 を返す", async ({ request }) => {
    const form = new FormData();
    form.append("files", new Blob(["x"]), "memo.txt");
    form.append("modified", "1700000000000");
    const res = await request.post("/api/csv-imports", { multipart: form });
    expect(res.status()).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ index: 0, code: "not-csv" }] });
  });
});
