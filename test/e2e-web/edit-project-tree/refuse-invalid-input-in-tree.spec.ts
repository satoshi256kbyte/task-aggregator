import { expect, test } from "@playwright/test";
import {
  dialog,
  field,
  idleServices,
  nav,
  openBoard,
  putProjects,
  saveButton,
  settingsOf,
  unique,
} from "./support";

test("edit-project-tree/refuse-invalid-input-in-tree", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const first = unique("重なる名前");
    const second = unique("もう1つ");
    await putProjects(request, [
      { name: first, sources: ["https://github.com/org/one"] },
      { name: second, sources: ["https://github.com/org/two"] },
    ]);
    await openBoard(page, first);
    const before = await settingsOf(request);

    // ほかの案件と重なる名前
    await nav(page)
      .getByRole("button", { name: `${second}を編集` })
      .click();
    await field(page, "案件の名前").fill(first);
    await saveButton(page).click();
    const name = field(page, "案件の名前");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toBeFocused();
    await expect(dialog(page).getByRole("alert")).toContainText("名前が重なっています");
    await expect(name).toHaveValue(first);
    await page.keyboard.press("Escape");

    // 形の違う URL
    await nav(page)
      .getByRole("button", { name: `${first}に取得元を足す` })
      .click();
    await field(page, "取得元の URL").fill("ftp://bad.example/x");
    await saveButton(page).click();
    await expect(dialog(page).getByRole("alert")).toContainText("URL の形が正しくありません");
    await expect(field(page, "取得元の URL")).toHaveValue("ftp://bad.example/x");
    expect(await settingsOf(request)).toEqual(before);
    await field(page, "取得元の URL").fill("https://github.com/org/three");
    await saveButton(page).click();
    await expect(dialog(page)).toHaveCount(0);

    expect((await settingsOf(request)).projects[1]).toEqual(before.projects[1]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
