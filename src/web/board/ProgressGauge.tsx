import { useRef, useState } from "preact/hooks";
import type { ProgressGroup } from "../../core/progress-gauge";
import { ProgressDialog } from "./ProgressDialog";

export interface ProgressGaugeProps {
  group: ProgressGroup;
  dialogId: string;
}

function valueText(value: number | null): string {
  if (value === null) return "算出不可";
  const text = value
    .toFixed(2)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*?)0+$/, "$1");
  return `${text}件`;
}

function markerStyle(value: number | null, total: number): { left: string } {
  if (value === null || total === 0) return { left: "0%" };
  return { left: `${String(Math.min(100, Math.max(0, (value / total) * 100)))}%` };
}

export function ProgressGauge({ group, dialogId }: ProgressGaugeProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { metrics } = group;
  const label = `${group.name} のバーンダウンチャートを開く。理想 ${valueText(metrics.ideal)}、計画 ${valueText(metrics.planned)}、実績 ${valueText(metrics.actual)}`;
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
          <span
            class="progress-gauge-marker progress-gauge-marker-ideal"
            style={markerStyle(metrics.ideal, metrics.total)}
          >
            ●
          </span>
          <span
            class="progress-gauge-marker progress-gauge-marker-planned"
            style={markerStyle(metrics.planned, metrics.total)}
          >
            ▲
          </span>
          <span
            class="progress-gauge-marker progress-gauge-marker-actual"
            style={markerStyle(metrics.actual, metrics.total)}
          >
            ■
          </span>
        </span>
        <span class="progress-gauge-values">
          <span>理想 {valueText(metrics.ideal)}</span>
          <span>計画 {valueText(metrics.planned)}</span>
          <span>実績 {valueText(metrics.actual)}</span>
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
