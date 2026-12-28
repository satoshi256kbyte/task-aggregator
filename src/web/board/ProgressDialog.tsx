import { useEffect, useRef } from "preact/hooks";
import type { ProgressGroup } from "../../core/progress-gauge";
import { BurndownChart } from "./BurndownChart";

interface ProgressDialogProps {
  id: string;
  group: ProgressGroup;
  trigger: { current: HTMLButtonElement | null };
  onClose: () => void;
}

function focusable(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled)")];
}

function valueText(value: number | null): string {
  if (value === null) return "算出不可";
  const text = value
    .toFixed(2)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*?)0+$/, "$1");
  return `${text}件`;
}

export function ProgressDialog({ id, group, trigger, onClose }: ProgressDialogProps) {
  const close = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  useEffect(() => {
    close.current?.focus();
    return () => {
      trigger.current?.focus();
    };
  }, [trigger]);

  return (
    <div
      ref={dialog}
      class="progress-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key !== "Tab" || dialog.current === null) return;
        const controls = focusable(dialog.current);
        const first = controls[0];
        const last = controls.at(-1);
        if (first === undefined || last === undefined) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <section class="progress-dialog">
        <h2 id={titleId}>{`${group.name} のバーンダウンチャート`}</h2>
        <p id={descriptionId}>理想、計画、実績の残り件数と、その期間を示します。</p>
        <dl class="progress-dialog-values">
          <div>
            <dt>理想</dt>
            <dd>{valueText(group.metrics.ideal)}</dd>
          </div>
          <div>
            <dt>計画</dt>
            <dd>{valueText(group.metrics.planned)}</dd>
          </div>
          <div>
            <dt>実績</dt>
            <dd>{valueText(group.metrics.actual)}</dd>
          </div>
        </dl>
        {group.metrics.chart.kind === "chart" && (
          <p class="progress-dialog-period">
            {`期間 ${group.metrics.chart.points[0]?.date ?? ""} 〜 ${group.metrics.chart.points.at(-1)?.date ?? ""}`}
          </p>
        )}
        <div class="progress-dialog-chart">
          <BurndownChart result={group.metrics.chart} total={group.metrics.total} />
        </div>
        {group.metrics.chart.kind === "chart" && group.metrics.chart.assumed > 0 && (
          <p class="burndown-note">
            {`完了日が取れないため、最後に更新された日に完了したとみなした課題: ${String(group.metrics.chart.assumed)}件`}
          </p>
        )}
        <div class="progress-dialog-actions">
          <button ref={close} type="button" onClick={onClose}>
            閉じる
          </button>
        </div>
      </section>
    </div>
  );
}
