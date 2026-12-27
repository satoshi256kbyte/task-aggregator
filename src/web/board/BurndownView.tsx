// バーンダウンチャート(docs/画面構成.md「課題の画面」の「バーンダウンチャート」)。
// 送られたタスクから、src/core/ の純粋な関数で数え直す。サービスの印の切り替えを、画面の中だけで行うため。
import { computeBurndown } from "../../core/burndown";
import type { BurndownNone, BurndownPoint } from "../../core/burndown";
import type { BoardTask } from "../../core/messages";

export interface BurndownViewProps {
  /** サービスの印で見えているタスク。日付の範囲では絞らない */
  tasks: readonly BoardTask[];
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today: string;
}

const CHART = { width: 600, height: 300, left: 44, right: 12, top: 12, bottom: 28 } as const;

const NONE_TEXT: Record<BurndownNone, string> = {
  noIssues: "課題がありません",
  noDue: "期限のある課題がないため、期間が決まりません",
  tooLong: "期間が3,660日を超えるため、チャートを出しません",
};

function num(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : "0";
}

/** 文は計算の結果(日付と数)だけから作る。外から来る文字は入れない */
function chartLabel(points: readonly BurndownPoint[], total: number): string {
  const first = points[0]?.date ?? "";
  const last = points.at(-1)?.date ?? "";
  const todayRemaining = [...points].reverse().find((p) => p.remaining !== null)?.remaining;
  const tail =
    todayRemaining === undefined || todayRemaining === null
      ? "実線はなく、理想の線だけ"
      : `今日の残り ${String(todayRemaining)} 件`;
  return `バーンダウンチャート。期間 ${first} から ${last}、総件数 ${String(total)} 件、${tail}`;
}

function Chart({ points, total }: { points: readonly BurndownPoint[]; total: number }) {
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const bottom = CHART.top + plotH;
  const x = (i: number): number =>
    points.length < 2 ? CHART.left + plotW / 2 : CHART.left + (plotW * i) / (points.length - 1);
  const y = (value: number): number => CHART.top + plotH * (1 - value / total);
  const joined = (values: readonly { i: number; value: number }[]): string =>
    values.map(({ i, value }) => `${num(x(i))},${num(y(value))}`).join(" ");
  const actual = points.flatMap((p, i) =>
    p.remaining === null ? [] : [{ i, value: p.remaining }],
  );
  // 1点だけだと線にならないので、点を打つ
  const only = actual.length === 1 ? actual[0] : undefined;
  return (
    <svg
      class="burndown-chart"
      viewBox={`0 0 ${String(CHART.width)} ${String(CHART.height)}`}
      role="img"
      aria-label={chartLabel(points, total)}
    >
      <line
        class="burndown-axis"
        x1={num(CHART.left)}
        y1={num(bottom)}
        x2={num(CHART.left + plotW)}
        y2={num(bottom)}
      />
      <line
        class="burndown-axis"
        x1={num(CHART.left)}
        y1={num(CHART.top)}
        x2={num(CHART.left)}
        y2={num(bottom)}
      />
      <text class="burndown-label" x={num(CHART.left - 6)} y={num(CHART.top + 4)} text-anchor="end">
        {String(total)}
      </text>
      <text class="burndown-label" x={num(CHART.left - 6)} y={num(bottom)} text-anchor="end">
        0
      </text>
      <text class="burndown-label" x={num(CHART.left)} y={num(bottom + 18)} text-anchor="start">
        {points[0]?.date ?? ""}
      </text>
      <text
        class="burndown-label"
        x={num(CHART.left + plotW)}
        y={num(bottom + 18)}
        text-anchor="end"
      >
        {points.at(-1)?.date ?? ""}
      </text>
      <polyline
        class="burndown-ideal"
        fill="none"
        stroke-dasharray="6 4"
        points={joined(points.map((p, i) => ({ i, value: p.ideal })))}
      />
      {actual.length > 0 && (
        <polyline class="burndown-actual" fill="none" points={joined(actual)} />
      )}
      {only !== undefined && (
        <circle class="burndown-dot" cx={num(x(only.i))} cy={num(y(only.value))} r="3" />
      )}
    </svg>
  );
}

export function BurndownView({ tasks, today }: BurndownViewProps) {
  const result = computeBurndown(tasks, today);
  if (result.kind === "none") {
    return (
      <section class="burndown" aria-label="バーンダウンチャート">
        <p class="burndown-none">{NONE_TEXT[result.reason]}</p>
      </section>
    );
  }
  return (
    <section class="burndown" aria-label="バーンダウンチャート">
      <Chart points={result.points} total={result.total} />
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
      {result.assumed > 0 && (
        <p class="burndown-note">
          {`完了日が取れないため、最後に更新された日に完了したとみなした課題: ${String(result.assumed)}件`}
        </p>
      )}
    </section>
  );
}
