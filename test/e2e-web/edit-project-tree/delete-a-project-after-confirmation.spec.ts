import { expect, test } from "@playwright/test";
import {
  addSavedSearch,
  deleteButton,
  dialog,
  idleServices,
  nav,
  openBoard,
  putProjects,
  savedSearchNames,
  settingsOf,
  unique,
} from "./support";

test("edit-project-tree/delete-a-project-after-confirmation", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const gone = unique("消す案件");
    const stay = unique("残す案件");
    await putProjects(request, [
      { name: gone, sources: ["https://github.com/org/gone"] },
      { name: stay, sources: ["https://github.com/org/stay"] },
    ]);
    await addSavedSearch(request, gone, "一緒に消える条件");
    await addSavedSearch(request, stay, "ほかの案件の条件");
    await openBoard(page, gone);

    await nav(page)
      .getByRole("button", { name: `${gone}を消す` })
      .click();
    await expect(dialog(page)).toContainText("保存した検索条件 1件");
    await expect(dialog(page)).toContainText("一緒に消える条件");
    await deleteButton(page).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("link", { name: gone, exact: true })).toHaveCount(0);
    await expect(nav(page).getByRole("link", { name: stay, exact: true })).toBeFocused();
    await expect(page.getByRole("alert").filter({ hasText: "見つかりません" })).toBeVisible();
    expect((await settingsOf(request)).projects.map((p) => p.name)).toEqual([stay]);
    expect(await savedSearchNames(page, stay)).toEqual(["ほかの案件の条件"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
