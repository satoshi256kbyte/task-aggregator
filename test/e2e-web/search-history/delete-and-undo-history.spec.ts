import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { openSearchProject, searchBox, startSearchFake } from "../filter-tasks/search-support";
import { historyOption, openHistory, seedHistory, storedHistory } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const entries = ["ui", "bug", "perf"].map((value) => ({
  match: "by-kind" as const,
  keywords: [{ kind: "tag" as const, value }],
}));

async function values(page: Parameters<typeof storedHistory>[0]): Promise<string[]> {
  const saved = JSON.parse((await storedHistory(page)) ?? "null") as {
    entries: { keywords: { value: string }[] }[];
  } | null;
  return saved?.entries.map((e) => e.keywords[0]?.value ?? "") ?? [];
}

test.describe("search-history/delete-and-undo-history", () => {
  test("1件を確認なしで消し、通知の「元に戻す」で元の並びへ戻せる。キーボードだけでもできる", async ({
    page,
    request,
  }) => {
    api = await startSearchFake();
    await seedHistory(page, entries);
    await openSearchProject(page, request, "履歴を消す");
    await openHistory(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+Delete");
    expect(await values(page)).toEqual(["ui", "perf"]);
    const note = page.locator(".search-history-note");
    await expect(note).toContainText("履歴を1件消しました");

    await note.getByRole("button", { name: "元に戻す" }).click();
    expect(await values(page)).toEqual(["ui", "bug", "perf"]);
    await expect(note).toHaveCount(0);
  });

  test("「履歴をすべて消す」で全部消え、元に戻すと全部戻る", async ({ page, request }) => {
    api = await startSearchFake();
    await seedHistory(page, entries);
    await openSearchProject(page, request, "全部消す");
    await openHistory(page);
    await historyOption(page, "履歴をすべて消す").click();
    expect(await storedHistory(page)).toBeNull();
    const note = page.locator(".search-history-note");
    await expect(note).toContainText("履歴をすべて(3件)消しました");

    await note.getByRole("button", { name: "元に戻す" }).click();
    expect(await values(page)).toEqual(["ui", "bug", "perf"]);
    await searchBox(page).click();
    await expect(page.getByRole("group", { name: "履歴" })).toBeVisible();
  });
});
