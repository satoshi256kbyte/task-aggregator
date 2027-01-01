// 検索ボックス(docs/画面構成.md「検索ボックス」)。担当者、マイルストーン、タグのキーワードで絞る。
// 画面の中だけで検索し、保存操作だけ Web API を呼ぶ。候補と当てはまりは src/core/search.ts で決める。
// 履歴は src/core/search-history.ts と、ブラウザーの localStorage(src/web/search-history-store.ts)。
// 文字は Preact が文字として入れる(HTML として解釈しない)。
import { useEffect, useRef, useState } from "preact/hooks";
import {
  addKeyword,
  KIND_LABELS,
  MATCH_LABELS,
  MATCH_MODES,
  MATCH_NAMES,
  removeKeywordAt,
  suggestions,
} from "../../core/search";
import type { Keyword, MatchMode, Searchable } from "../../core/search";
import {
  historyFor,
  historyLabel,
  recordHistory,
  removeHistoryAt,
  restoreHistory,
} from "../../core/search-history";
import type { HistoryEntry } from "../../core/search-history";
import { readSearchHistory, writeSearchHistory } from "../search-history-store";
import type { SavedSearchSaveOutcome } from "./api";

const LISTBOX_ID = "search-candidates";
/** 履歴を消した通知を出しておく時間(ミリ秒)。過ぎると元に戻せない */
const UNDO_MS = 10_000;

export function keywordText(keyword: Keyword): string {
  return `${KIND_LABELS[keyword.kind]}: ${keyword.value}`;
}

export interface SearchBoxProps {
  /** 候補の出どころ。見せている範囲(案件、取得元、サービスの印)のタスク */
  tasks: readonly Searchable[];
  /** マイルストーンの組の題 → 元の名前。候補と札のポインターで見せる。なければ空 */
  milestoneTips?: ReadonlyMap<string, string>;
  keywords: readonly Keyword[];
  onChange: (keywords: Keyword[]) => void;
  /** 条件の組み合わせ方。なければ標準(by-kind)で、切り替えは出さない */
  match?: MatchMode;
  onMatchChange?: (match: MatchMode) => void;
  /** いま絞り込んで見せている課題の数。組み合わせ方を切り替えたときの読み上げに使う */
  resultCount?: number;
  /** 履歴を置く先。渡さなければブラウザーの localStorage。null は使えないこと */
  historyStorage?: Storage | null;
  onSave?:
    | ((
        name: string,
        keywords: readonly Keyword[],
        match: MatchMode,
      ) => Promise<SavedSearchSaveOutcome>)
    | undefined;
}

function tipOf(
  tips: ReadonlyMap<string, string> | undefined,
  keyword: Keyword,
): string | undefined {
  return keyword.kind === "milestone" ? tips?.get(keyword.value) : undefined;
}

type Item =
  | { type: "candidate"; keyword: Keyword }
  | { type: "history"; entry: HistoryEntry; index: number }
  | { type: "clear" };

type Announce = { type: "match" } | { type: "removed"; text: string };

interface UndoNote {
  text: string;
  removed: { index: number; entry: HistoryEntry }[];
}

export function SearchBox({
  tasks,
  milestoneTips,
  keywords,
  onChange,
  match = "by-kind",
  onMatchChange,
  resultCount,
  historyStorage,
  onSave,
}: SearchBoxProps) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => readSearchHistory(historyStorage));
  const [undo, setUndo] = useState<UndoNote | null>(null);
  const [announce, setAnnounce] = useState<Announce | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keywordsRef = useRef<HTMLUListElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // 外したあとにフォーカスを置く先。次の描き直しで、札のボタンの番号か入力欄へ移す
  const pendingFocus = useRef<number | "input" | null>(null);
  const latest = useRef({ keywords, match });
  latest.current = { keywords, match };

  const candidates = suggestions(tasks, text);
  const historyRows = focused && !dismissed ? historyFor(history, text) : [];
  const items: Item[] = [
    ...candidates.map((keyword): Item => ({ type: "candidate", keyword })),
    ...historyRows.map((entry): Item => ({
      type: "history",
      entry,
      index: history.indexOf(entry),
    })),
    ...(historyRows.length > 0 ? [{ type: "clear" } as const] : []),
  ];
  const open = items.length > 0;
  const current = open ? Math.min(active, items.length - 1) : -1;

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === "input") inputRef.current?.focus();
    else keywordsRef.current?.querySelectorAll("button")[target]?.focus();
  });

  useEffect(() => {
    if (undo === null) return;
    const timer = setTimeout(() => {
      setUndo(null);
    }, UNDO_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [undo]);

  // ページを離れるときにも残す。入れかけの文字は残さない
  useEffect(() => {
    const onPageHide = () => {
      const { keywords: kw, match: m } = latest.current;
      if (kw.length === 0) return;
      writeSearchHistory(recordHistory(readSearchHistory(historyStorage), m, kw), historyStorage);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [historyStorage]);

  const record = (kw: readonly Keyword[], m: MatchMode) => {
    if (kw.length === 0) return;
    const next = recordHistory(readSearchHistory(historyStorage), m, kw);
    writeSearchHistory(next, historyStorage);
    setHistory(next);
  };

  const choose = (keyword: Keyword) => {
    onChange(addKeyword(keywords, keyword));
    setText("");
    setActive(0);
  };

  const chooseHistory = (entry: HistoryEntry) => {
    onChange(entry.keywords.map((k) => ({ ...k })));
    onMatchChange?.(entry.match);
    record(entry.keywords, entry.match);
    setAnnounce(null);
    setText("");
    setActive(0);
    setDismissed(true);
  };

  const commitHistory = (next: HistoryEntry[], removed: UndoNote["removed"], note: string) => {
    writeSearchHistory(next, historyStorage);
    setHistory(next);
    setUndo({ text: note, removed });
    setActive(0);
  };

  const deleteHistory = (index: number) => {
    const entry = history[index];
    if (entry === undefined) return;
    commitHistory(removeHistoryAt(history, index), [{ index, entry }], "履歴を1件消しました");
  };

  const clearHistory = () => {
    if (history.length === 0) return;
    commitHistory(
      [],
      history.map((entry, index) => ({ index, entry })),
      `履歴をすべて(${String(history.length)}件)消しました`,
    );
  };

  const undoHistory = () => {
    if (undo === null) return;
    const next = restoreHistory(readSearchHistory(historyStorage), undo.removed);
    writeSearchHistory(next, historyStorage);
    setHistory(next);
    setUndo(null);
  };

  const activate = (item: Item) => {
    if (item.type === "candidate") choose(item.keyword);
    else if (item.type === "history") chooseHistory(item.entry);
    else clearHistory();
  };

  const removeAt = (index: number, focusAfter: "keep" | "move") => {
    const keyword = keywords[index];
    if (keyword === undefined) return;
    const remaining = keywords.length - 1;
    onChange(removeKeywordAt(keywords, index));
    setAnnounce({
      type: "removed",
      text: `${KIND_LABELS[keyword.kind]} ${keyword.value} を外しました。残り${String(remaining)}件`,
    });
    if (focusAfter === "move") {
      // 次の札、なければ前の札、なければ入力欄
      pendingFocus.current = index < remaining ? index : index - 1 >= 0 ? index - 1 : "input";
    }
  };

  const save = async () => {
    if (onSave === undefined) return;
    setSaving(true);
    setSaveError("");
    const outcome = await onSave(saveName, keywords, match);
    setSaving(false);
    if (outcome.kind === "saved") {
      setSaveName("");
      setSaveOpen(false);
      return;
    }
    setSaveError(
      outcome.kind === "invalid"
        ? "名前が空か長すぎるか、同じ名前がすでにあります"
        : "保存できませんでした。もう一度試してください",
    );
  };

  const moveMatch = (from: number, delta: number, radios: HTMLElement) => {
    const next = MATCH_MODES[(from + delta + MATCH_MODES.length) % MATCH_MODES.length];
    if (next === undefined) return;
    onMatchChange?.(next);
    setAnnounce({ type: "match" });
    radios.parentElement
      ?.querySelectorAll<HTMLElement>("[role='radio']")
      [MATCH_MODES.indexOf(next)]?.focus();
  };

  const activeId = current >= 0 ? `${LISTBOX_ID}-${String(current)}` : undefined;
  const candidateCount = candidates.length;
  const announceText =
    announce === null
      ? ""
      : announce.type === "removed"
        ? announce.text
        : `組み合わせ方: ${MATCH_NAMES[match]}。${String(resultCount ?? 0)}件`;

  const optionProps = (index: number, item: Item) => ({
    id: `${LISTBOX_ID}-${String(index)}`,
    role: "option" as const,
    "aria-selected": index === current,
    class: index === current ? "active" : undefined,
    // 入力欄のフォーカスを外さずに選ぶため、click でなく mousedown で決める
    onMouseDown: (event: MouseEvent) => {
      event.preventDefault();
      activate(item);
    },
  });

  return (
    <div
      class="search"
      ref={rootRef}
      onFocusOut={(event) => {
        // 検索ボックスと札の場所の外へフォーカスが移ったときに、履歴へ残す
        const next = event.relatedTarget;
        if (next instanceof Node && rootRef.current?.contains(next)) return;
        record(keywords, match);
      }}
    >
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="担当者、マイルストーン、タグで絞る"
        placeholder="担当者、マイルストーン、タグで絞る"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={LISTBOX_ID}
        aria-activedescendant={activeId}
        value={text}
        onFocus={() => {
          setFocused(true);
          setDismissed(false);
          setHistory(readSearchHistory(historyStorage));
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onInput={(event) => {
          setText(event.currentTarget.value);
          setActive(0);
          setDismissed(false);
        }}
        onKeyDown={(event) => {
          const input = event.currentTarget;
          if (event.key === "ArrowDown" && open) {
            event.preventDefault();
            setActive((current + 1) % items.length);
          } else if (event.key === "ArrowUp" && open) {
            event.preventDefault();
            setActive((current - 1 + items.length) % items.length);
          } else if (event.key === "Enter") {
            // 候補も履歴もないときの Enter は何もしない
            event.preventDefault();
            const chosen = items[current];
            if (chosen !== undefined) activate(chosen);
          } else if (event.key === "Escape") {
            if (text !== "") setText("");
            else setDismissed(true);
          } else if (event.key === "Delete" && event.shiftKey) {
            const item = items[current];
            if (item?.type === "history") {
              event.preventDefault();
              deleteHistory(item.index);
            }
          } else if (
            event.key === "Backspace" &&
            !event.isComposing &&
            input.value === "" &&
            keywords.length > 0
          ) {
            // 空の入力欄の Backspace で、最後の札を外す。フォーカスは入力欄のまま
            event.preventDefault();
            removeAt(keywords.length - 1, "keep");
          } else if (
            event.key === "ArrowLeft" &&
            !event.isComposing &&
            input.value === "" &&
            keywords.length > 0
          ) {
            event.preventDefault();
            keywordsRef.current?.querySelectorAll("button")[keywords.length - 1]?.focus();
          }
        }}
      />
      {open && (
        <div id={LISTBOX_ID} role="listbox" aria-label="候補" class="search-candidates">
          {candidateCount > 0 && (
            <div role="group" aria-label="候補">
              <div class="search-group-title" role="presentation">
                候補
              </div>
              {candidates.map((candidate, index) => (
                <div
                  key={`${candidate.kind}\u0000${candidate.value}`}
                  {...optionProps(index, items[index] as Item)}
                  title={tipOf(milestoneTips, candidate)}
                >
                  {keywordText(candidate)}
                </div>
              ))}
            </div>
          )}
          {historyRows.length > 0 && (
            <div role="group" aria-label="履歴">
              <div class="search-group-title" role="presentation">
                履歴
              </div>
              {items.slice(candidateCount).map((item, offset) => {
                const index = candidateCount + offset;
                if (item.type === "history") {
                  return (
                    <div
                      key={`history\u0000${String(item.index)}`}
                      {...optionProps(index, item)}
                      class={`search-history-row${index === current ? " active" : ""}`}
                      aria-label={historyLabel(item.entry)}
                    >
                      <span class="search-history-text">{historyLabel(item.entry)}</span>
                      <button
                        type="button"
                        tabindex={-1}
                        aria-label={`履歴「${historyLabel(item.entry)}」を消す`}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          deleteHistory(item.index);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                }
                return (
                  <div key="clear" {...optionProps(index, item)}>
                    履歴をすべて消す
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {!open && text.trim() !== "" && (
        <p class="search-none" role="status">
          候補はありません
        </p>
      )}
      {keywords.length > 0 && (
        <ul class="keywords" aria-label="キーワード" ref={keywordsRef}>
          {keywords.map((keyword, index) => (
            <li key={`${keyword.kind}\u0000${keyword.value}`} class="keyword">
              <span class="keyword-text" title={tipOf(milestoneTips, keyword) ?? keyword.value}>
                {keywordText(keyword)}
              </span>
              <button
                type="button"
                aria-label={`キーワード「${keywordText(keyword)}」を外す`}
                onClick={() => {
                  removeAt(index, "keep");
                }}
                onKeyDown={(event) => {
                  const buttons = keywordsRef.current?.querySelectorAll("button");
                  if (event.key === "Delete" || event.key === "Backspace") {
                    event.preventDefault();
                    removeAt(index, "move");
                  } else if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    buttons?.[index - 1]?.focus();
                  } else if (event.key === "ArrowRight") {
                    event.preventDefault();
                    if (index + 1 < keywords.length) buttons?.[index + 1]?.focus();
                    else inputRef.current?.focus();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    inputRef.current?.focus();
                  }
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {keywords.length >= 2 && onMatchChange !== undefined && (
        <div role="radiogroup" aria-label="条件の組み合わせ方" class="match-modes">
          {MATCH_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={mode === match}
              tabindex={mode === match ? 0 : -1}
              onClick={() => {
                onMatchChange(mode);
                setAnnounce({ type: "match" });
              }}
              onKeyDown={(event) => {
                const from = MATCH_MODES.indexOf(match);
                if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                  event.preventDefault();
                  moveMatch(from, 1, event.currentTarget);
                } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                  event.preventDefault();
                  moveMatch(from, -1, event.currentTarget);
                }
              }}
            >
              {MATCH_LABELS[mode]}
            </button>
          ))}
        </div>
      )}
      <p class="search-announce" role="status">
        {announceText}
      </p>
      {undo !== null && (
        <p class="search-history-note" role="status">
          {undo.text}。
          <button type="button" onClick={undoHistory}>
            元に戻す
          </button>
        </p>
      )}
      {onSave !== undefined && !saveOpen && (
        <button
          type="button"
          class="save-search-open"
          onClick={() => {
            setSaveOpen(true);
          }}
        >
          この条件を保存
        </button>
      )}
      {onSave !== undefined && saveOpen && (
        <div class="save-search-form">
          <label>
            保存する名前
            <input
              type="text"
              value={saveName}
              maxLength={100}
              onInput={(event) => {
                setSaveName(event.currentTarget.value);
              }}
            />
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              void save();
            }}
          >
            保存
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setSaveOpen(false);
              setSaveError("");
            }}
          >
            やめる
          </button>
          {saveError !== "" && (
            <p class="save-search-error" role="alert">
              {saveError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
