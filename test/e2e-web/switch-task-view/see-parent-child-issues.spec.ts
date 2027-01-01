import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  fakeServices,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
} from "../board-support";
import { ganttRows, githubRepo, issue, listRows, pull } from "../parent-child/support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const REPO = "org/switch-tree";

test.describe("switch-task-view/see-parent-child-issues", () => {
  test("ガントと一覧が同じ親子の木を示し、「子課題を隠す」を切り替えると、どちらの見せ方でも子課題と枝が隠れ、戻る", async ({
    page,
    request,
  }) => {
    const project = unique("見せ方と親子");
    api = await fakeServices(
      githubRepo(REPO, () => [
        issue(REPO, 1, "親", { due: daysFromToday(3) }),
        issue(REPO, 2, "子", { due: daysFromToday(4), parent: 1 }),
        pull(REPO, 5, "子のPR", "closes #2"),
      ]),
    );
    await putProjects(request, [{ name: project, sources: [`https://github.com/${REPO}`] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);

    const tree = ["1:親", "2:子", "3:子のPR"];
    expect(await ganttRows(page)).toEqual(tree);
    await showList(page);
    expect(await listRows(page)).toEqual(tree);

    const hide = page.getByRole("switch", { name: "子課題を隠す" });
    await hide.check();
    expect(await listRows(page)).toEqual(["1:親"]);
    await showGantt(page);
    expect(await ganttRows(page)).toEqual(["1:親"]);
    await hide.uncheck();
    expect(await ganttRows(page)).toEqual(tree);
    await showList(page);
    expect(await listRows(page)).toEqual(tree);
  });
});
