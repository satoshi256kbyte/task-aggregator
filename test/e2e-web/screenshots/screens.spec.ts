// PR に貼るスクリーンショットを撮る(CONTRIBUTING.md「画面を変える PR」)。`pnpm run screenshots` のときだけ動く。
// 写すのは作り物の案件と課題だけ。トークン、実在の名前、社内の URL は写さない。
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import {
  daysFromToday,
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  showList,
  writeCsv,
} from "../board-support";

const OUT = join(process.cwd(), "screenshots");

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

test("課題の画面と設定の画面を撮る", async ({ page, request }) => {
  const project = "サンプル案件";
  api = await fakeServices((req) => {
    if (req.url.startsWith("/repos/org/screenshot/issues?")) {
      return {
        status: 200,
        body: [
          githubIssue("org/screenshot", 1, "スクリーンショットの課題", {
            assignees: [{ login: "yamada" }, { login: "sato" }],
            milestone: { title: "v1", due_on: daysFromToday(3) },
          }),
          githubIssue("org/screenshot", 2, "スクリーンショットの別課題", {
            assignees: [{ login: "sato" }],
            milestone: { title: "v2", due_on: daysFromToday(10) },
          }),
          {
            ...githubIssue("org/screenshot", 3, "スクリーンショットの PR"),
            body: "DEMO-1 を直す",
            pull_request: { merged_at: null },
            draft: false,
          },
        ],
      };
    }
    if (req.url.startsWith("/repos/org/screenshot/issues/comments"))
      return { status: 200, body: [] };
    if (req.url === "/graphql") return NO_PULLS;
    return undefined;
  });
  const csv = writeCsv([
    {
      key: "DEMO-1",
      title: "ログイン画面の文言を直す",
      assignee: "山田 太郎",
      start: daysFromToday(-4),
      due: daysFromToday(3),
    },
    {
      key: "DEMO-2",
      title: "一覧の並び替えを足す",
      assignee: "佐藤 花子",
      start: daysFromToday(2),
      due: daysFromToday(10),
    },
    { key: "DEMO-3", title: "期限が過ぎた課題", start: daysFromToday(-12), due: daysFromToday(-5) },
    {
      key: "DEMO-4",
      title: "終わった課題",
      status: "完了",
      start: daysFromToday(-9),
      due: daysFromToday(-2),
    },
    { key: "DEMO-5", title: "期限だけの課題", due: daysFromToday(20) },
  ]);
  await putProjects(
    request,
    [
      {
        name: project,
        sources: [
          "https://github.com/org/screenshot",
          { url: "https://example.backlog.com/projects/DEMO", csv },
        ],
      },
    ],
    [
      { name: "山田 太郎", accounts: ["山田 太郎", "t-yamada", "yamada"] },
      { name: "佐藤 花子", accounts: ["sato"] },
    ],
  );
  await openBoard(page, project);
  await page.getByRole("button", { name: "全部の案件を取り直す", exact: true }).click();
  await shoot(page, "refetch-dialog");
  await page.getByRole("dialog").getByRole("button", { name: "やめる", exact: true }).click();
  await refreshAndRedraw(page);
  await shoot(page, "board-gantt-progress");
  await page.getByRole("combobox", { name: "担当者、マイルストーン、タグで絞る" }).fill("山田");
  await page.getByRole("combobox", { name: "担当者、マイルストーン、タグで絞る" }).press("Enter");
  await page.getByRole("button", { name: "この条件を保存", exact: true }).click();
  await shoot(page, "saved-search-save-form");
  await page.getByLabel("保存する名前").fill("保存条件");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await shoot(page, "saved-search-nav");
  await page.getByRole("button", { name: "保存した検索「保存条件」を消す" }).click();
  await shoot(page, "saved-search-undo");
  await page.getByRole("button", { name: "元に戻す", exact: true }).click();
  await shoot(page, "board-gantt");
  // 名寄せ(Spec 025)。ガントで始め、名前を選んだ状態を撮る
  await page.getByRole("button", { name: "名寄せ", exact: true }).click();
  await shoot(page, "name-matching-gantt");
  await page.locator(".gantt-assignees .name-choice").first().click();
  await shoot(page, "name-matching-gantt-selected");
  await page.getByRole("button", { name: "名寄せをやめる", exact: true }).click();
  await showList(page);
  await page.getByRole("checkbox", { name: "見えている課題をすべて選ぶ" }).check();
  await page.getByRole("button", { name: "期限を昇順に並べる" }).click();
  await shoot(page, "board-list");
  await page.getByRole("button", { name: "名寄せ", exact: true }).click();
  await page.locator("table.task-list .name-choice").first().click();
  await shoot(page, "name-matching-list-selected");
  await page.getByRole("button", { name: "名寄せをやめる", exact: true }).click();
  await page.getByRole("button", { name: "案件の一覧を閉じる", exact: true }).click();
  await shoot(page, "board-nav-closed");
  await page.getByRole("button", { name: "案件の一覧を開く", exact: true }).click();
  await page.getByRole("link", { name: "PR/MR", exact: true }).click();
  await shoot(page, "pr-mr-list");
  await page
    .getByRole("group", { name: "見せ方" })
    .getByRole("button", { name: "バーンダウン" })
    .click();
  await shoot(page, "board-burndown");
  await page.locator(".progress-gauge").first().click();
  await shoot(page, "board-progress-dialog");
  await page.getByRole("dialog").getByRole("button", { name: "閉じる", exact: true }).click();

  await page.goto("/settings");
  await page.getByRole("button", { name: "保存", exact: true }).waitFor();
  await shoot(page, "settings");
  await page.getByRole("tab", { name: "担当者の対応表" }).click();
  await page.getByRole("heading", { name: "担当者の対応表" }).waitFor();
  await shoot(page, "settings-members");

  // 名寄せで選んだ表記が、設定の新しい行に入った画面
  await openBoard(page, project);
  await showList(page);
  await page.getByRole("button", { name: "名寄せ", exact: true }).click();
  await page.locator("table.task-list .name-choice").first().click();
  await page.getByRole("button", { name: "名寄せを保存", exact: true }).click();
  await page.waitForURL("**/settings");
  await page.getByRole("heading", { name: "担当者の対応表" }).waitFor();
  await shoot(page, "name-matching-settings-prefilled");
});
