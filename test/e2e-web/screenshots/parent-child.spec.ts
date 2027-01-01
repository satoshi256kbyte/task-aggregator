// 親子関係の画面を撮る(CONTRIBUTING.md「画面を変える PR」)。`pnpm run screenshots` のときだけ動く。
// 写すのは作り物の案件と課題だけ。トークン、実在の名前、社内の URL は写さない。
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  daysFromToday,
  fakeServices,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
  writeCsv,
} from "../board-support";
import { githubRepo, issue, pull } from "../parent-child/support";

const OUT = join(process.cwd(), "screenshots");
const REPO = "org/family";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

async function shoot(page: Page, name: string): Promise<void> {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: join(OUT, `${name}-${scheme}.png`), fullPage: true });
  }
}

test("親課題、子課題、PR を撮る", async ({ page, request }) => {
  const project = "サンプル案件";
  api = await fakeServices(
    githubRepo(REPO, () => [
      issue(REPO, 1, "画面の文言を見直す", { due: daysFromToday(6) }),
      issue(REPO, 2, "ログイン画面の文言を直す", { due: daysFromToday(3), parent: 1 }),
      issue(REPO, 3, "一覧の見出しを直す", { due: daysFromToday(5), parent: 1 }),
      issue(REPO, 4, "別の課題の子", { due: daysFromToday(8), parent: 99 }),
      pull(REPO, 10, "文言の一覧を足す", "closes #1"),
      pull(REPO, 11, "ログインの文言を直す", "closes #2"),
    ]),
  );
  const csv = writeCsv([
    {
      key: "DEMO-1",
      title: "一覧の並び替えを足す",
      start: daysFromToday(-2),
      due: daysFromToday(7),
    },
    {
      key: "DEMO-2",
      title: "並び替えの列を決める",
      start: daysFromToday(-2),
      due: daysFromToday(2),
      parent: "DEMO-1",
    },
  ]);
  await putProjects(request, [
    {
      name: project,
      sources: [
        `https://github.com/${REPO}`,
        { url: "https://example.backlog.com/projects/DEMO", csv },
      ],
    },
  ]);
  await openBoard(page, project);
  await refreshAndRedraw(page);
  await shoot(page, "parent-child-gantt");
  await showList(page);
  await shoot(page, "parent-child-list");

  // 子課題を隠すスイッチは、この機能で足す。前の画面には、ない
  const hide = page.getByRole("switch", { name: "子課題を隠す" });
  if ((await hide.count()) === 0) return;
  await hide.check();
  await shoot(page, "parent-child-list-hidden");
  await showGantt(page);
  await shoot(page, "parent-child-gantt-hidden");
});
