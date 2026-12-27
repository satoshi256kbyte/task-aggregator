import { expect, test } from "@playwright/test";
import { unique } from "../edit-settings/support";
import {
  daysFromToday,
  openList,
  putProjects,
  refreshAndRedraw,
  showGantt,
  showList,
  titles,
  writeCsv,
} from "../board-support";

test.describe("filter-tasks/filter-by-date-range", () => {
  test("既定は今日の14日前から28日後までで、遅れた未完了と日付のない課題は出て、範囲の外は出ない。範囲を選ぶと絞られる", async ({
    page,
    request,
  }) => {
    const project = unique("日付");
    const csv = writeCsv([
      { key: "D-1", title: "範囲の中", due: daysFromToday(5) },
      { key: "D-2", title: "遅れている", due: daysFromToday(-30) },
      { key: "D-3", title: "終わった昔", status: "完了", due: daysFromToday(-30) },
      { key: "D-4", title: "ずっと先", due: daysFromToday(60) },
      { key: "D-5", title: "日付なし" },
    ]);
    await putProjects(request, [
      { name: project, sources: [{ url: "https://example.backlog.com/projects/D", csv }] },
    ]);
    await openList(page, project);
    await refreshAndRedraw(page);

    const inputs = page.locator(".date-range input[type='date']");
    await expect(inputs.nth(0)).toHaveValue(daysFromToday(-14));
    await expect(inputs.nth(1)).toHaveValue(daysFromToday(28));
    expect((await titles(page)).sort()).toEqual(["日付なし", "範囲の中", "遅れている"].sort());

    await inputs.nth(1).fill(daysFromToday(90));
    expect((await titles(page)).sort()).toEqual(
      ["ずっと先", "日付なし", "範囲の中", "遅れている"].sort(),
    );

    // ガントの横軸も、選んだ日付の範囲になる
    await showGantt(page);
    await expect(page.locator(".gantt-range")).toHaveText(
      `${daysFromToday(-14)} 〜 ${daysFromToday(90)}`,
    );
    await showList(page);

    // 始まりを終わりより後にする値は受け付けない
    await inputs.nth(0).fill(daysFromToday(120));
    await expect(inputs.nth(0)).toHaveValue(daysFromToday(-14));
  });
});
