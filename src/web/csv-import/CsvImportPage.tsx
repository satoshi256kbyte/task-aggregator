// CSV の取り込みの画面(docs/画面構成.md「CSV の取り込みの画面の作り」、docs/機能-CSVの一括取り込み.md)。
// ファイルの名前、取得元の名前、理由は、Preact が文字として入れる(HTML として解釈しない)。ファイルの中身は、画面では読まない。
import { useEffect, useRef, useState } from "preact/hooks";
import { filterPicked } from "../../core/csv-import";
import type { CsvImportDecision, CsvImportFile, CsvImportState } from "../../core/messages";
import { sessionStore, type HandoffStore } from "../name-matching-store";
import { writeCsvHandoff } from "../csv-import-store";
import type { CsvImportApi, PickedCsv } from "./api";
import {
  EXPIRED_NOTE,
  OLDER_NOTE,
  REASON_LABEL,
  REJECT_LABEL,
  STATE_LABEL,
  SUPERSEDED_NOTE,
  sizeText,
} from "./labels";
import type { CsvImportStore } from "./store";
import { useCsvAnnouncement, useCsvImportState } from "./store";

export interface CsvImportPageProps {
  api: CsvImportApi;
  store: CsvImportStore;
  /** 「案件の追加へ進む」の一時データを置く先。null は使えないこと */
  handoffStore?: HandoffStore | null;
  /** 設定の画面を開く。テストで差し替える */
  navigate?: (path: string) => void;
  /** 取り込みが終わって、ナビゲーションなどを読み直す合図 */
  onSettled?: () => void;
}

const ADD_PROJECT = "add-project";
const IGNORE = "ignore";

/** 同じ名前と大きさと更新時刻の CSV は、1つにまとめる */
function sameFile(a: PickedCsv, b: PickedCsv): boolean {
  return a.name === b.name && a.size === b.size && a.modified === b.modified;
}

function toPicked(file: File): PickedCsv {
  return { file, name: file.name, size: file.size, modified: file.lastModified };
}

function reasonText(file: CsvImportFile): string {
  if (file.state === "superseded") return SUPERSEDED_NOTE;
  if (file.state === "older") return OLDER_NOTE;
  if (file.state === "expired") return EXPIRED_NOTE;
  if (file.state === "failed" && file.reason !== undefined) return REASON_LABEL[file.reason];
  return "";
}

function targetText(file: CsvImportFile): string {
  if (file.target === undefined) return "";
  return `${file.target.projectNames.join("、")} / ${file.target.sourceLabel}`;
}

function WaitingChoice({
  file,
  value,
  onChange,
  disabled,
}: {
  file: CsvImportFile;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const name = `choice-${String(file.index)}`;
  const candidates = file.candidates ?? [];
  return (
    <fieldset class="csv-waiting" disabled={disabled}>
      <legend>{file.name}</legend>
      <p>
        {candidates.length === 0
          ? `プロジェクトキー ${file.projectKey ?? ""} に当てはまる取得元がありません。`
          : `プロジェクトキー ${file.projectKey ?? ""} に当てはまる取得元が${String(candidates.length)}つあります。`}
      </p>
      {candidates.map((candidate) => (
        <label key={candidate.id} class="csv-choice">
          <input
            type="radio"
            name={name}
            value={candidate.id}
            checked={value === candidate.id}
            onChange={() => {
              onChange(candidate.id);
            }}
          />
          {`${candidate.projectNames.join("、")}、${candidate.host}、${candidate.key}`}
          {candidate.csvPath && "(csv の場所あり。次の更新は、その場所のファイルで置き換えます)"}
        </label>
      ))}
      {candidates.length === 0 && (
        <label class="csv-choice">
          <input
            type="radio"
            name={name}
            value={ADD_PROJECT}
            checked={value === ADD_PROJECT}
            onChange={() => {
              onChange(ADD_PROJECT);
            }}
          />
          案件の追加へ進む
        </label>
      )}
      <label class="csv-choice">
        <input
          type="radio"
          name={name}
          value={IGNORE}
          checked={value === IGNORE}
          onChange={() => {
            onChange(IGNORE);
          }}
        />
        取り込まない
      </label>
    </fieldset>
  );
}

export function CsvImportPage({
  api,
  store,
  handoffStore = sessionStore(),
  navigate = (path) => {
    window.location.assign(path);
  },
  onSettled,
}: CsvImportPageProps) {
  const state = useCsvImportState(store);
  const announcement = useCsvAnnouncement(state);
  const [picked, setPicked] = useState<PickedCsv[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [starting, setStarting] = useState(false);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [deciding, setDeciding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const choiceHeading = useRef<HTMLHeadingElement>(null);

  // 開いたとき、いまの様子を読む(進んでいれば、進み具合が出る)
  useEffect(() => {
    void store.refresh();
  }, [store]);

  // 終わったとき、ナビゲーションを読み直す
  const wasRunning = useRef(false);
  useEffect(() => {
    if (state === null) return;
    if (wasRunning.current && !state.running) onSettled?.();
    wasRunning.current = state.running;
  }, [state?.running]);

  // 始めていない一覧があるまま離れるときは、ブラウザーの離脱確認を出す(始めたあとは止まらないので出さない)
  useEffect(() => {
    if (picked.length === 0) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [picked.length === 0]);

  // 渡す場所の外へ落としたファイルを、ブラウザーが開かないようにする
  useEffect(() => {
    const stop = (event: DragEvent) => {
      event.preventDefault();
    };
    document.addEventListener("dragover", stop);
    document.addEventListener("drop", stop);
    return () => {
      document.removeEventListener("dragover", stop);
      document.removeEventListener("drop", stop);
    };
  }, []);

  const add = (files: readonly File[]) => {
    if (files.length === 0) return;
    setNotice("");
    const incoming = files.map(toPicked).filter((file, index, all) => {
      return (
        !picked.some((c) => sameFile(c, file)) &&
        all.findIndex((other) => sameFile(other, file)) === index
      );
    });
    const result = filterPicked(picked, incoming);
    setRejected(result.rejected.map((r) => `${r.name}: ${REJECT_LABEL[r.code]}`));
    setPicked(result.accepted);
  };

  const busy = state?.running === true || (state?.waiting ?? 0) > 0;

  const start = async () => {
    if (picked.length === 0 || starting) return;
    setStarting(true);
    setNotice("");
    const stamp = store.stamp();
    const outcome = await api.start(picked);
    setStarting(false);
    if (outcome.kind === "started") {
      store.accept(stamp, outcome.state);
      setPicked([]);
      setRejected([]);
      setChoices({});
    } else if (outcome.kind === "busy") {
      setNotice(
        "更新などが進んでいるか、選択待ちが残っています。終わってから、もう一度押してください",
      );
      void store.refresh();
    } else if (outcome.kind === "invalid") {
      setNotice("渡せない CSV があります。一覧を見直してください");
    } else if (outcome.kind === "too-large") {
      setNotice("CSV の大きさの合計が大きすぎます。数を減らしてください");
    } else {
      setNotice("取り込みを始められませんでした。もう一度試してください");
    }
  };

  const waitingFiles = (state?.files ?? []).filter((file) => file.state === "waiting");
  const decidable = waitingFiles.filter((file) => (choices[file.index] ?? "") !== "");

  const submitChoices = async () => {
    const decisions: CsvImportDecision[] = [];
    const toAdd: CsvImportFile[] = [];
    for (const file of decidable) {
      const value = choices[file.index] ?? "";
      if (value === IGNORE) decisions.push({ index: file.index, action: "ignore" });
      else if (value === ADD_PROJECT) toAdd.push(file);
      else decisions.push({ index: file.index, action: "target", target: value });
    }
    setDeciding(true);
    setNotice("");
    if (decisions.length > 0) {
      const stamp = store.stamp();
      const outcome = await api.decide(decisions);
      if (outcome.kind === "ok") {
        store.accept(stamp, outcome.state);
        setChoices({});
        onSettled?.();
      } else if (outcome.kind === "busy") {
        setNotice("更新などが進んでいます。終わってから、選び直してください");
        setDeciding(false);
        return;
      } else {
        setNotice("選んだ内容を反映できませんでした。読み直しました。もう一度選んでください");
        void store.refresh();
        setDeciding(false);
        return;
      }
    }
    setDeciding(false);
    const first = toAdd[0];
    if (first?.projectKey !== undefined) {
      if (
        !writeCsvHandoff(handoffStore, { version: 1, kind: "csv-import", key: first.projectKey })
      ) {
        setNotice("案件の追加へ進めませんでした(このブラウザーの設定で、一時的な保存が使えません)");
        return;
      }
      navigate("/settings");
    }
  };

  const close = async () => {
    const stamp = store.stamp();
    const next = await api.close();
    if (next !== null) store.accept(stamp, next);
  };

  const force = async (index: number) => {
    setNotice("");
    const stamp = store.stamp();
    const outcome = await api.decide([{ index, action: "force" }]);
    if (outcome.kind === "ok") {
      store.accept(stamp, outcome.state);
      onSettled?.();
    } else if (outcome.kind === "busy") {
      setNotice("更新などが進んでいます。終わってから、もう一度選んでください");
    } else {
      setNotice("取り込めませんでした。読み直しました");
      void store.refresh();
    }
  };

  const files = state?.files ?? [];
  const showResults = state !== null && state.total > 0;

  return (
    <section aria-labelledby="csv-import-title" class="csv-import">
      <h2 id="csv-import-title" tabIndex={-1}>
        CSV の取り込み
      </h2>
      <p>
        Backlog から書き出した CSV を、まとめて渡します。CSV
        の中のプロジェクトキーで、案件の取得元へ振り分けます。Backlog へは通信しません。
      </p>
      <div
        class={`csv-drop${dragging ? " csv-drop-over" : ""}`}
        data-testid="csv-drop"
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragging(false);
          add([...(event.dataTransfer?.files ?? [])]);
        }}
      >
        <p>ここへ CSV をドラッグ&ドロップするか、ボタンで選びます。</p>
        <button
          type="button"
          onClick={() => {
            input.current?.click();
          }}
        >
          ファイルを選ぶ
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".csv,text/csv"
          class="csv-file-input"
          aria-label="CSV のファイル"
          tabIndex={-1}
          onChange={(event) => {
            const target = event.currentTarget;
            add([...(target.files ?? [])]);
            target.value = "";
          }}
        />
      </div>
      {rejected.length > 0 && (
        <div role="alert" class="csv-rejected">
          <p>次のファイルは、一覧に入れませんでした。</p>
          <ul>
            {rejected.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {picked.length > 0 && (
        <>
          <h3>渡す CSV</h3>
          <ul class="csv-picked">
            {picked.map((file) => (
              <li key={`${file.name}\n${String(file.size)}\n${String(file.modified)}`}>
                <span>{file.name}</span> <span class="csv-size">{sizeText(file.size)}</span>{" "}
                <button
                  type="button"
                  aria-label={`${file.name} を外す`}
                  onClick={() => {
                    setPicked((current) => current.filter((c) => c !== file));
                    setRejected([]);
                  }}
                >
                  外す
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div class="csv-actions">
        <button
          type="button"
          disabled={picked.length === 0 || starting}
          onClick={() => {
            void start();
          }}
        >
          取り込みを始める
        </button>
      </div>
      {notice !== "" && <p role="alert">{notice}</p>}
      <p role="status" class="csv-status">
        {announcement}
        {waitingFiles.length > 0 && (
          <>
            {" "}
            <button
              type="button"
              class="csv-goto-choice"
              onClick={() => {
                choiceHeading.current?.focus();
              }}
            >
              選ぶ場所へ
            </button>
          </>
        )}
      </p>
      {showResults && (
        <div class="csv-progress">
          <h3 id="csv-progress-title">
            {state.running ? "取り込み中" : "取り込みの結果"}{" "}
            <span class="csv-count">{`${String(state.done)}/${String(state.total)}`}</span>
          </h3>
          <progress aria-label="CSV の取り込みの進み具合" value={state.done} max={state.total} />
        </div>
      )}
      {waitingFiles.length > 0 && (
        <div class="csv-waiting-area">
          <h3 tabIndex={-1} ref={choiceHeading}>
            取り込み先を選ぶ CSV(選択待ち {String(waitingFiles.length)}件)
          </h3>
          <p>選択待ちの CSV は、サーバーのメモリに30分だけ預かります。保存はしません。</p>
          {waitingFiles.map((file) => (
            <WaitingChoice
              key={file.index}
              file={file}
              value={choices[file.index] ?? ""}
              disabled={deciding}
              onChange={(value) => {
                setChoices((current) => ({ ...current, [file.index]: value }));
              }}
            />
          ))}
          <button
            type="button"
            disabled={decidable.length === 0 || deciding || state?.running === true}
            onClick={() => {
              void submitChoices();
            }}
          >
            選んで進める
          </button>
        </div>
      )}
      {showResults && (
        <table class="csv-results">
          <caption>ファイルごとの状態</caption>
          <thead>
            <tr>
              <th scope="col">ファイル</th>
              <th scope="col">状態</th>
              <th scope="col">取り込み先</th>
              <th scope="col">理由、飛ばした行</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => (
              <tr key={file.index}>
                <td>{file.name}</td>
                <td>{STATE_LABEL[file.state]}</td>
                <td>{targetText(file)}</td>
                <td>
                  {[
                    reasonText(file),
                    file.skippedRows === undefined
                      ? ""
                      : `別のキーなどの ${String(file.skippedRows)} 行を飛ばしました`,
                  ]
                    .filter((text) => text !== "")
                    .join("。")}
                </td>
                <td>
                  {file.forceable === true && (
                    <button
                      type="button"
                      aria-label={`${file.name} をそれでも取り込む`}
                      disabled={state.running}
                      onClick={() => {
                        void force(file.index);
                      }}
                    >
                      それでも取り込む
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {showResults && !busy && (
        <button
          type="button"
          onClick={() => {
            void close();
          }}
        >
          結果を閉じる
        </button>
      )}
    </section>
  );
}

export type { CsvImportState };
