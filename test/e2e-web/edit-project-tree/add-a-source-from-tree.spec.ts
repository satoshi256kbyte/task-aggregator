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

test("edit-project-tree/add-a-source-from-tree", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("取得元を足す");
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/first"] }]);
    await addSavedSearch(request, project, "取得元を足しても残る");
    await openBoard(page, project);

    await nav(page)
      .getByRole("button", { name: `${project}に取得元を足す` })
      .click();
    await field(page, "取得元の URL").fill("https://github.com/org/second");
    await saveButton(page).click();

    await expect(dialog(page)).toHaveCount(0);
    expect((await settingsOf(request)).projects[0]?.sources).toEqual([
      "https://github.com/org/first",
      "https://github.com/org/second",
    ]);
    await expect(nav(page).getByRole("button", { name: "org/secondを編集" })).toBeVisible();
    expect(await savedSearchNames(page, project)).toEqual(["取得元を足しても残る"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
