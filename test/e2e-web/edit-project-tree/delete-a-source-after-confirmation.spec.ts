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

test("edit-project-tree/delete-a-source-after-confirmation", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("取得元を消す");
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/gone", "https://github.com/org/stay"] },
    ]);
    await addSavedSearch(request, project, "取得元を消しても残る");
    await openBoard(page, project);

    await nav(page)
      .getByRole("button", { name: `org/goneを消す(${project})` })
      .click();
    await expect(dialog(page)).toContainText("org/gone");
    await expect(dialog(page)).toContainText(project);
    await expect(dialog(page).getByRole("button", { name: "やめる" })).toBeFocused();
    await deleteButton(page).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("button", { name: "org/goneを編集" })).toHaveCount(0);
    // 残った取得元は1つだけなので、「×」は出ない
    await expect(nav(page).getByRole("button", { name: /を消す\(/ })).toHaveCount(0);
    expect((await settingsOf(request)).projects[0]?.sources).toEqual([
      "https://github.com/org/stay",
    ]);
    expect(await savedSearchNames(page, project)).toEqual(["取得元を消しても残る"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
