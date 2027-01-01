import { expect, test } from "@playwright/test";
import {
  addSavedSearch,
  dialog,
  idleServices,
  nav,
  openBoard,
  putProjects,
  savedSearchNames,
  settingsOf,
  unique,
} from "./support";

test("edit-project-tree/cancel-delete-keeps-everything", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("やめる案件");
    await putProjects(request, [
      { name: project, sources: ["https://github.com/org/a", "https://github.com/org/b"] },
    ]);
    await addSavedSearch(request, project, "消えない条件");
    await openBoard(page, project);
    const before = await settingsOf(request);
    const puts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PUT") puts.push(r.url());
    });

    const trigger = nav(page).getByRole("button", { name: `${project}を消す` });
    await trigger.click();
    await expect(dialog(page).getByRole("button", { name: "やめる" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();

    const source = nav(page).getByRole("button", { name: `org/aを消す(${project})` });
    await source.click();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(source).toBeFocused();

    expect(puts).toEqual([]);
    expect(await settingsOf(request)).toEqual(before);
    expect(await savedSearchNames(page, project)).toEqual(["消えない条件"]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
