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

test("edit-project-tree/edit-a-source-from-tree", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("取得元を直す");
    await putProjects(request, [
      {
        name: project,
        sources: ["https://github.com/org/old", "https://gitlab.com/group/keep"],
      },
    ]);
    await addSavedSearch(request, project, "取得元を直しても残る");
    await openBoard(page, project);

    await nav(page).getByRole("button", { name: "org/oldを編集" }).click();
    await expect(field(page, "取得元の URL")).toHaveValue("https://github.com/org/old");
    await expect(dialog(page)).toContainText("URL を変えると");
    await field(page, "取得元の URL").fill("https://github.com/org/new");
    await saveButton(page).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(nav(page).getByRole("button", { name: "org/newを編集" })).toBeFocused();
    expect((await settingsOf(request)).projects[0]?.sources).toEqual([
      "https://github.com/org/new",
      "https://gitlab.com/group/keep",
    ]);
    expect(await savedSearchNames(page, project)).toEqual(["取得元を直しても残る"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
