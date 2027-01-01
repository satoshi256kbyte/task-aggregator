import { expect, test } from "@playwright/test";
import {
  addSavedSearch,
  dialog,
  field,
  idleServices,
  nav,
  openBoard,
  putProjects,
  saveButton,
  savedSearchNames,
  settingsOf,
  unique,
} from "./support";

test("edit-project-tree/edit-a-project-from-tree", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const before = unique("直す前");
    const after = unique("直した後");
    await putProjects(request, [{ name: before, sources: ["https://github.com/org/rename"] }]);
    await addSavedSearch(request, before, "名前を変えても残る");
    const idBefore = (await settingsOf(request)).projects[0]?.id;
    await openBoard(page, before);

    await nav(page)
      .getByRole("button", { name: `${before}を編集` })
      .click();
    await expect(dialog(page)).toContainText("キーを変えると");
    await field(page, "案件の名前").fill(after);
    await field(page, "案件のキー").fill("RENAMED");
    await saveButton(page).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("button", { name: `${after}を編集` })).toBeFocused();
    expect((await settingsOf(request)).projects[0]).toMatchObject({
      id: idBefore,
      name: after,
      key: "RENAMED",
    });
    expect(await savedSearchNames(page, after)).toEqual(["名前を変えても残る"]);

    // 保存せずに閉じると、何も変わらない
    await nav(page)
      .getByRole("button", { name: `${after}を編集` })
      .click();
    await field(page, "案件の名前").fill("保存しない");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    expect((await settingsOf(request)).projects[0]?.name).toBe(after);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
