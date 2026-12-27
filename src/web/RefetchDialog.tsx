import { useEffect, useRef, useState } from "preact/hooks";
import type { RefetchSummary } from "../core/messages";

const SERVICE_LABELS = [
  ["backlog", "Backlog API"],
  ["github", "GitHub API"],
  ["gitlab", "GitLab API"],
] as const;

export interface RefetchDialogProps {
  summary: RefetchSummary;
  disabled: boolean;
  onConfirm: () => void;
}

function focusable(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled)")];
}

export function RefetchDialog({ summary, disabled, onConfirm }: RefetchDialogProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      cancel.current?.focus();
      return () => {
        trigger.current?.focus();
      };
    }
    return undefined;
  }, [open]);

  const close = () => {
    setOpen(false);
  };
  const confirm = () => {
    onConfirm();
    close();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        class="refetch"
        title="全部の案件を取り直す"
        aria-label="全部の案件を取り直す"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
        }}
      >
        全部の案件を取り直す
      </button>
      {open && (
        <div
          ref={dialog}
          class="refetch-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refetch-dialog-title"
          aria-describedby="refetch-dialog-description"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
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
          <section class="refetch-dialog" aria-label="全部の案件を取り直すの確認">
            <h2 id="refetch-dialog-title">全部の案件を取り直しますか</h2>
            <p id="refetch-dialog-description">
              次の取得元から課題を取り直します。Backlog CSV は置いてあるファイルを読み直すだけで、
              Backlog API から新しく取りません。
            </p>
            <ul class="refetch-summary">
              {SERVICE_LABELS.map(([service, label]) => (
                <li key={service}>{`${label}: ${String(summary.api[service])}件`}</li>
              ))}
              <li>{`Backlog CSV: ${String(summary.csv)}件`}</li>
            </ul>
            <div class="refetch-dialog-actions">
              <button ref={cancel} type="button" onClick={close}>
                やめる
              </button>
              <button type="button" onClick={confirm}>
                取り直す
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
