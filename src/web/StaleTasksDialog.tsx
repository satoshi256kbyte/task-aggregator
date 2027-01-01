// 「古い課題を削除」の確認(docs/画面構成.md「古い課題の削除の確認」、docs/機能-古い課題の削除.md)。
// 文字は Preact が文字として入れる。日数、件数、取得元の名前は、HTML として解釈しない。
import { useEffect, useRef, useState } from "preact/hooks";
import type { StaleTasksResponse } from "../core/messages";
import {
  DEFAULT_STALE_DAYS,
  MAX_STALE_DAYS,
  MIN_STALE_DAYS,
  isStaleDays,
} from "../core/stale-tasks";
import type { StaleCountOutcome, StaleDeleteOutcome } from "./board/api";

/** 日数の入力が止まってから、件数を問い合わせるまでの待ち(ミリ秒) */
export const STALE_INPUT_DEBOUNCE_MS = 300;

export interface StaleTasksDialogProps {
  count: (days: number) => Promise<StaleCountOutcome>;
  remove: (days: number, expected: number) => Promise<StaleDeleteOutcome>;
  /** 更新か全部取り直しの途中 */
  disabled: boolean;
  /** 消したあと。課題の画面を描き直す */
  onDeleted: () => void;
}

type Counts = { kind: "loading" } | { kind: "ok"; counts: StaleTasksResponse } | { kind: "failed" };

const EFFECTS = [
  "消すのは手元の控えだけで、元のサービスの課題は消えません。",
  "消した課題は、バーンダウンチャートの総件数と過去の線から外れます。",
  "元のサービスで変わった課題は、次の更新で戻ります。全部取り直すと、消した課題も戻ります。",
  "Backlog の CSV の取得元は、対象にしません。",
];

function focusable(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")];
}

/** 入力の文字を日数にする。整数で1〜3650でなければ null */
function daysOf(text: string): number | null {
  if (!/^\d{1,5}$/.test(text.trim())) return null;
  const days = Number(text.trim());
  return isStaleDays(days) ? days : null;
}

export function StaleTasksDialog({ count, remove, disabled, onDeleted }: StaleTasksDialogProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(String(DEFAULT_STALE_DAYS));
  const [counts, setCounts] = useState<Counts>({ kind: "loading" });
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState("");
  const [deleting, setDeleting] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  // 古い応答が新しい応答を上書きしないよう、問い合わせに番号を振る
  const issued = useRef(0);
  const days = daysOf(text);

  useEffect(() => {
    if (open) {
      cancel.current?.focus();
      return () => {
        trigger.current?.focus();
      };
    }
    return undefined;
  }, [open]);

  // 開いたときと、日数の入力が止まったときに、件数を問い合わせる。範囲外なら、問い合わせない
  useEffect(() => {
    if (!open || days === null) return undefined;
    const stamp = ++issued.current;
    setCounts({ kind: "loading" });
    const timer = setTimeout(() => {
      void count(days).then((outcome) => {
        if (stamp !== issued.current) return;
        setCounts(
          outcome.kind === "ok" ? { kind: "ok", counts: outcome.counts } : { kind: "failed" },
        );
      });
    }, STALE_INPUT_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [open, days, count]);

  const close = () => {
    issued.current += 1;
    setOpen(false);
  };

  const confirm = (expected: number, chosen: number) => {
    setDeleting(true);
    void remove(chosen, expected).then((outcome) => {
      setDeleting(false);
      if (outcome.kind === "deleted") {
        close();
        setResult(
          `古い課題を${String(outcome.result.deleted)}件削除しました。控えに残った課題は${String(outcome.result.remaining)}件です。`,
        );
        onDeleted();
      } else if (outcome.kind === "changed") {
        issued.current += 1;
        setCounts({ kind: "ok", counts: outcome.current });
        setNotice(
          "確かめたあとに対象の件数が変わりました。何も消していません。件数を確かめ直してください。",
        );
      } else if (outcome.kind === "busy") {
        close();
        setResult("更新の途中のため、削除を始められませんでした。終わってから選び直してください。");
      } else {
        setNotice("削除できませんでした。何も消していません。");
      }
    });
  };

  const ready = counts.kind === "ok" && days !== null ? counts.counts : null;
  const canDelete = ready !== null && ready.total > 0 && !deleting;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        class="stale-tasks"
        title="古い課題を削除"
        aria-label="古い課題を削除"
        disabled={disabled}
        onClick={() => {
          setResult("");
          setNotice("");
          setCounts({ kind: "loading" });
          setOpen(true);
        }}
      >
        古い課題を削除
      </button>
      {result !== "" && (
        <p role="status" class="nav-status">
          {result}
        </p>
      )}
      {open && (
        <div
          ref={dialog}
          class="refetch-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stale-tasks-title"
          aria-describedby="stale-tasks-description"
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
          <section class="refetch-dialog" aria-label="古い課題を削除の確認">
            <h2 id="stale-tasks-title">古い課題を削除しますか</h2>
            <p id="stale-tasks-description">
              完了してから指定の日数以上たった課題を、手元の控えから削除します。開いている課題は消しません。
            </p>
            <p>
              <label>
                日数(1〜3650の整数)
                <input
                  type="number"
                  inputMode="numeric"
                  min={MIN_STALE_DAYS}
                  max={MAX_STALE_DAYS}
                  step={1}
                  value={text}
                  aria-invalid={days === null}
                  onInput={(event) => {
                    setNotice("");
                    setText(event.currentTarget.value);
                  }}
                />
              </label>
            </p>
            {days === null && (
              <p role="alert">{`日数は${String(MIN_STALE_DAYS)}〜${String(MAX_STALE_DAYS)}の整数で入れてください。`}</p>
            )}
            {days !== null && counts.kind === "loading" && <p>件数を数えています。</p>}
            {days !== null && counts.kind === "failed" && (
              <p role="alert">件数を数えられませんでした。</p>
            )}
            {notice !== "" && <p role="alert">{notice}</p>}
            {ready !== null && (
              <div role="status">
                {ready.total === 0 ? (
                  <p>対象の課題は0件です。</p>
                ) : (
                  <ul class="refetch-summary">
                    {ready.sources.map((source) => (
                      <li key={source.sourceKey}>
                        {`${source.label}${source.projectName === undefined ? "" : `(${source.projectName})`}: ${String(source.count)}件`}
                      </li>
                    ))}
                    <li>{`合計: ${String(ready.total)}件`}</li>
                  </ul>
                )}
              </div>
            )}
            <ul class="stale-effects">
              {EFFECTS.map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
            </ul>
            <div class="refetch-dialog-actions">
              <button ref={cancel} type="button" onClick={close}>
                やめる
              </button>
              {canDelete && days !== null && (
                <button
                  type="button"
                  onClick={() => {
                    confirm(ready.total, days);
                  }}
                >
                  削除する
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
