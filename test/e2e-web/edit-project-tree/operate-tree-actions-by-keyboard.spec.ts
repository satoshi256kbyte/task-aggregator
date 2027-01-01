import { expect, test } from "@playwright/test";
import {
  dialog,
  field,
  idleServices,
  nav,
  openBoard,
  putProjects,
  settingsOf,
  unique,
} from "./support";

test("edit-project-tree/operate-tree-actions-by-keyboard", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("キーボード");
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/k1", "https://github.com/org/k2"] },
    ]);
    await openBoard(page, project);

    // 読み上げの名前を持つボタンを Enter で押す。中にフォーカスが移り、Tab は中で循環し、Escape で戻る
    const edit = nav(page).getByRole("button", { name: `${project}を編集` });
    await edit.focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveAttribute("aria-modal", "true");
    await expect(field(page, "案件の名前")).toBeFocused();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press("Tab");
    await expect(dialog(page).locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();

    // キーボードだけで取得元を足す。結果は role="status" で伝わる
    const add = nav(page).getByRole("button", { name: `${project}に取得元を足す` });
    await add.focus();
    await page.keyboard.press("Space");
    await field(page, "取得元の URL").fill("https://github.com/org/k3");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("status").first()).toContainText("取得元を足しました");

    // 消す確認を進める。最初のフォーカスは「やめる」
    const remove = nav(page).getByRole("button", { name: `org/k1を消す(${project})` });
    await remove.focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByRole("button", { name: "やめる" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("status").first()).toContainText("取得元を外しました");
    await expect(nav(page).getByRole("link", { name: project, exact: true })).toBeFocused();
    expect((await settingsOf(request)).projects[0]?.sources).toEqual([
      "https://github.com/org/k2",
      "https://github.com/org/k3",
    ]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
