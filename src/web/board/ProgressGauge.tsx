import { useRef, useState } from "preact/hooks";
import type { ProgressGroup } from "../../core/progress-gauge";
import { ProgressDialog } from "./ProgressDialog";

export interface ProgressGaugeProps {
  group: ProgressGroup;
  dialogId: string;
}

function valueText(value: number | null, ideal = false): string {
  if (value === null) return "算出不可";
  const text = ideal
    ? value.toFixed(1).replace(/\.0$/, "")
    : value
        .toFixed(2)
        .replace(/\.0+$/, "")
        .replace(/(\.\d*?)0+$/, "$1");
  return `${text}件`;
}

function markerStyle(value: number | null, total: number): { left: string } {
  if (value === null || total === 0) return { left: "0%" };
  return { left: `${String(Math.min(100, Math.max(0, (value / total) * 100)))}%` };
}

export function ProgressGaugeLegend() {
  return (
    <ul class="progress-gauge-legend" aria-label="進捗の印の凡例">
      <li>
        <span class="progress-gauge-legend-marker progress-gauge-legend-ideal" aria-hidden="true">
          ●
        </span>
        理想
      </li>
      <li>
        <span class="progress-gauge-legend-marker progress-gauge-legend-planned" aria-hidden="true">
          ▲
        </span>
        計画
      </li>
      <li>
        <span class="progress-gauge-legend-marker progress-gauge-legend-actual" aria-hidden="true">
          ■
        </span>
        実績
      </li>
    </ul>
  );
}

export function ProgressGauge({ group, dialogId }: ProgressGaugeProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { metrics } = group;
  const idealText = valueText(metrics.ideal, true);
  const plannedText = valueText(metrics.planned);
  const actualText = valueText(metrics.actual);
  const label = `${group.name} のバーンダウンチャートを開く。理想 ${idealText}、計画 ${plannedText}、実績 ${actualText}`;
  return (
    <>
      <button
        ref={trigger}
        type="button"
        class="progress-gauge"
        aria-label={label}
        onClick={() => {
          setOpen(true);
        }}
      >
        <span class="progress-gauge-name">{group.name}</span>
        <span class="progress-gauge-track" aria-hidden="true">
          <span class="progress-gauge-lane progress-gauge-lane-ideal">
            <span
              class="progress-gauge-marker progress-gauge-marker-ideal"
              style={markerStyle(metrics.ideal, metrics.total)}
            >
              ●
            </span>
          </span>
          <span class="progress-gauge-lane progress-gauge-lane-planned">
            <span
              class="progress-gauge-marker progress-gauge-marker-planned"
              style={markerStyle(metrics.planned, metrics.total)}
            >
              ▲
            </span>
          </span>
          <span class="progress-gauge-lane progress-gauge-lane-actual">
            <span
              class="progress-gauge-marker progress-gauge-marker-actual"
              style={markerStyle(metrics.actual, metrics.total)}
            >
              ■
            </span>
          </span>
          <span class="progress-gauge-scale-start">0件</span>
          <span class="progress-gauge-scale-end">{`${String(metrics.total)}件`}</span>
        </span>
        <span class="progress-gauge-values">
          <span>理想 {idealText}</span>
          <span>計画 {plannedText}</span>
          <span>実績 {actualText}</span>
        </span>
      </button>
      {open && (
        <ProgressDialog
          id={dialogId}
          group={group}
          trigger={trigger}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
