import { expect, test } from "@playwright/test";
import {
  changeOutside,
  deleteButton,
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

test("edit-project-tree/keep-input-when-settings-changed-outside", async ({ page, request }) => {
  const api = await idleServices();
  try {
    const project = unique("外で変わる");
    const renamed = `${project}-直した`;
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/outside"] }]);
    await openBoard(page, project);

    await nav(page)
      .getByRole("button", { name: `${project}を編集` })
      .click();
    await field(page, "案件の名前").fill(renamed);
    await changeOutside(request, [{ name: "外の人", accounts: ["outsider"] }]);

    await saveButton(page).click();
    await expect(dialog(page).getByRole("alert")).toContainText("設定が外で変わりました");
    await expect(field(page, "案件の名前")).toHaveValue(renamed);
    expect((await settingsOf(request)).projects[0]?.name).toBe(project);

    // 入れた内容が残っているので、そのままもう一度保存できる
    await saveButton(page).click();
    await expect(dialog(page)).toHaveCount(0);
    expect((await settingsOf(request)).projects[0]?.name).toBe(renamed);

    // 消す確認は、消さずに閉じて伝える
    await nav(page)
      .getByRole("button", { name: `${renamed}を消す` })
      .click();
    await changeOutside(request, []);
    await deleteButton(page).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(
      page.getByRole("alert").filter({ hasText: "設定が外で変わりました" }),
    ).toBeVisible();
    expect((await settingsOf(request)).projects.map((p) => p.name)).toEqual([renamed]);
    expect(api.count()).toBe(0);
  } finally {
    await api.close();
  }
});
