import { expect, test } from "@playwright/test";
import {
  addSavedSearch,
  field,
  idleServices,
  nav,
  openBoard,
  putProjects,
  saveButton,
  savedSearchNames,
  unique,
} from "./support";

test("edit-project-tree/add-a-project-from-tree", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const existing = unique("既存");
    const added = unique("木から足す");
    await putProjects(request, [{ name: existing, sources: ["https://github.com/org/existing"] }]);
    await addSavedSearch(request, existing, "残る条件");
    await openBoard(page, existing);

    await nav(page).getByRole("button", { name: "案件を足す" }).click();
    await field(page, "案件の名前").fill(added);
    await field(page, "取得元の URL").fill("https://github.com/org/added");
    await saveButton(page).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(nav(page).getByRole("link", { name: added, exact: true })).toBeFocused();
    await expect(nav(page).getByRole("status").first()).toContainText(added);
    // 並びの最後に入り、足す前からある案件の保存条件は残る
    const names = await nav(page).locator(".project-tree-heading > a").allTextContents();
    expect(names.at(-1)).toBe(added);
    expect(await savedSearchNames(page, existing)).toEqual(["残る条件"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
