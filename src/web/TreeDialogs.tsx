// 案件の木の編集の入力の画面と、消す確認(docs/画面構成.md「案件の木の編集」、docs/機能-案件の木の編集.md)。
// 文字は Preact が文字として入れる。案件の名前、取得元の名前、保存した検索条件の名前は、HTML として解釈しない。
import { useEffect, useRef, useState } from "preact/hooks";
import type { SavedSearchSummary } from "../core/messages";
import type { SourceForm } from "../core/tree-edit";

export type FieldName = "name" | "key" | "url" | "startField" | "dueField" | "csv";

/** 入力の画面の項目。`note` は、項目に付ける読み上げの名前 */
const FIELDS: Record<FieldName, { label: string; aria: string }> = {
  name: { label: "名前", aria: "案件の名前" },
  key: { label: "キー(空でもよい)", aria: "案件のキー" },
  url: { label: "取得元の URL", aria: "取得元の URL" },
  startField: { label: "開始日の項目名(GitHub Projects)", aria: "開始日の項目名" },
  dueField: { label: "期限の項目名(GitHub Projects)", aria: "期限の項目名" },
  csv: { label: "CSV の場所(Backlog)", aria: "CSV の場所" },
};

export interface EditValues {
  name: string;
  key: string;
  source: SourceForm;
}

export type SubmitOutcome =
  | { kind: "saved" }
  /** 入力の画面を閉じない。項目ごとの理由と、項目に結べない理由 */
  | { kind: "invalid"; fields: Partial<Record<FieldName, string>>; message?: string }
  /** 入力の画面を閉じず、入れた内容を残す */
  | { kind: "retry"; message: string }
  /** 対象がもうない。入力の画面を閉じる */
  | { kind: "gone"; message: string };

export interface EditDialogProps {
  title: string;
  fields: readonly FieldName[];
  initial: EditValues;
  /** 保存の前に伝える文 */
  notes: readonly string[];
  submit: (values: EditValues) => Promise<SubmitOutcome>;
  /** 閉じる。`restoreFocus` が真なら、押した操作へフォーカスを戻す */
  onClose: (restoreFocus: boolean) => void;
}

function focusable(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")];
}

/** Escape で閉じ、Tab を中で循環させる */
function trapKeys(event: KeyboardEvent, dialog: HTMLElement | null, close: () => void): void {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key !== "Tab" || dialog === null) return;
  const controls = focusable(dialog);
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
}

export function EditDialog({ title, fields, initial, notes, submit, onClose }: EditDialogProps) {
  const [values, setValues] = useState<EditValues>(initial);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    dialog.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  const valueOf = (field: FieldName): string =>
    field === "name" || field === "key" ? values[field] : values.source[field];
  const setValue = (field: FieldName, value: string) => {
    setValues((current) =>
      field === "name" || field === "key"
        ? { ...current, [field]: value }
        : { ...current, source: { ...current.source, [field]: value } },
    );
  };

  const save = () => {
    setSaving(true);
    setErrors({});
    setMessage("");
    void submit(values).then((outcome) => {
      if (!alive.current) return;
      setSaving(false);
      if (outcome.kind === "saved") return;
      if (outcome.kind === "gone") {
        onClose(false);
        return;
      }
      if (outcome.kind === "invalid") {
        setErrors(outcome.fields);
        setMessage(outcome.message ?? "");
        const first = fields.find((field) => outcome.fields[field] !== undefined);
        if (first !== undefined) {
          setTimeout(() => {
            dialog.current
              ?.querySelector<HTMLInputElement>(`input[data-field="${first}"]`)
              ?.focus();
          }, 0);
        }
        return;
      }
      setMessage(outcome.message);
    });
  };

  return (
    <div
      ref={dialog}
      class="refetch-dialog-backdrop tree-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tree-dialog-title"
      onKeyDown={(event) => {
        trapKeys(event, dialog.current, () => {
          onClose(true);
        });
      }}
    >
      <form
        class="refetch-dialog tree-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) save();
        }}
      >
        <h2 id="tree-dialog-title">{title}</h2>
        {notes.map((note) => (
          <p key={note} class="tree-dialog-note">
            {note}
          </p>
        ))}
        {fields.map((field) => {
          const error = errors[field];
          const errorId = `tree-dialog-error-${field}`;
          return (
            <label key={field} class="tree-dialog-field">
              {FIELDS[field].label}
              <input
                data-field={field}
                value={valueOf(field)}
                aria-label={FIELDS[field].aria}
                aria-invalid={error === undefined ? undefined : "true"}
                aria-describedby={error === undefined ? undefined : errorId}
                onInput={(event) => {
                  setValue(field, event.currentTarget.value);
                }}
              />
              {error !== undefined && (
                <span id={errorId} class="tree-dialog-error" role="alert">
                  {error}
                </span>
              )}
            </label>
          );
        })}
        {message !== "" && (
          <p class="tree-dialog-error" role="alert">
            {message}
          </p>
        )}
        <div class="refetch-dialog-actions">
          <button
            type="button"
            onClick={() => {
              onClose(true);
            }}
          >
            やめる
          </button>
          <button type="submit" disabled={saving}>
            保存
          </button>
        </div>
      </form>
    </div>
  );
}

export interface DeleteDialogProps {
  title: string;
  /** 確認に出す文。消えるもの、消えないもの、控えの扱い */
  lines: readonly string[];
  /** 消える保存した検索条件(案件を消すときだけ) */
  savedSearches?: readonly SavedSearchSummary[];
  confirm: () => Promise<
    { kind: "deleted" } | { kind: "retry"; message: string } | { kind: "gone" }
  >;
  onClose: (restoreFocus: boolean) => void;
}

export function DeleteDialog({
  title,
  lines,
  savedSearches = [],
  confirm,
  onClose,
}: DeleteDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    cancel.current?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  return (
    <div
      ref={dialog}
      class="refetch-dialog-backdrop tree-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tree-dialog-title"
      aria-describedby="tree-dialog-description"
      onKeyDown={(event) => {
        trapKeys(event, dialog.current, () => {
          onClose(true);
        });
      }}
    >
      <section class="refetch-dialog tree-dialog">
        <h2 id="tree-dialog-title">{title}</h2>
        <div id="tree-dialog-description">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {savedSearches.length > 0 && (
            <>
              <p>{`保存した検索条件 ${String(savedSearches.length)}件も消えます。元に戻せません。`}</p>
              <ul class="tree-dialog-searches">
                {savedSearches.map((saved) => (
                  <li key={saved.id}>{saved.name}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        {message !== "" && <p role="alert">{message}</p>}
        <div class="refetch-dialog-actions">
          <button
            ref={cancel}
            type="button"
            onClick={() => {
              onClose(true);
            }}
          >
            やめる
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setDeleting(true);
              void confirm().then((outcome) => {
                if (!alive.current) return;
                setDeleting(false);
                if (outcome.kind === "retry") setMessage(outcome.message);
              });
            }}
          >
            消す
          </button>
        </div>
      </section>
    </div>
  );
}
