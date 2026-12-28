// バーンダウンチャートと進捗の横棒(docs/画面構成.md「課題の画面」)。
import { computeProgressGroups } from "../../core/progress-gauge";
import type { BoardTask } from "../../core/messages";
import { BurndownChart, NONE_TEXT } from "./BurndownChart";
import { ProgressGauge, ProgressGaugeLegend } from "./ProgressGauge";

export interface BurndownViewProps {
  /** サービスの印と検索キーワードで見えているタスク。日付の範囲では絞らない */
  tasks: readonly BoardTask[];
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today: string;
}

export function BurndownView({ tasks, today }: BurndownViewProps) {
  const groups = computeProgressGroups(tasks, today);
  const overall = groups[0];
  if (
    overall === undefined ||
    (overall.metrics.chart.kind === "none" && overall.metrics.total === 0)
  ) {
    return (
      <section class="burndown" aria-label="バーンダウンチャート">
        <p class="burndown-none">{NONE_TEXT.noIssues}</p>
      </section>
    );
  }
  const chart = overall.metrics.chart;
  return (
    <section class="burndown" aria-label="バーンダウンチャート">
      <BurndownChart result={chart} total={overall.metrics.total} />
      {chart.kind === "chart" && (
        <>
          <ul class="burndown-legend">
            <li>
              <span class="burndown-swatch legend-actual" />
              実際の残り
            </li>
            <li>
              <span class="burndown-swatch legend-ideal" />
              理想
            </li>
          </ul>
          {chart.assumed > 0 && (
            <p class="burndown-note">
              {`完了日が取れないため、最後に更新された日に完了したとみなした課題: ${String(chart.assumed)}件`}
            </p>
          )}
        </>
      )}
      {groups.length > 1 && (
        <>
          <ProgressGaugeLegend />
          <div class="progress-gauge-groups">
            <h3>マイルストーン別</h3>
            <div class="progress-gauge-list">
              {groups
                .filter((group) => group.kind === "milestone")
                .map((group, index) => (
                  <ProgressGauge
                    key={`${group.kind}-${group.name}`}
                    group={group}
                    dialogId={`progress-dialog-milestone-${String(index)}`}
                  />
                ))}
            </div>
            <h3>担当者別</h3>
            <div class="progress-gauge-list">
              {groups
                .filter((group) => group.kind === "assignee")
                .map((group, index) => (
                  <ProgressGauge
                    key={`${group.kind}-${group.name}`}
                    group={group}
                    dialogId={`progress-dialog-assignee-${String(index)}`}
                  />
                ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
