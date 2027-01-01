// 検索ボックス(docs/画面構成.md「検索ボックス」)。担当者、マイルストーン、タグのキーワードで絞る。
// 画面の中だけで検索し、保存操作だけ Web API を呼ぶ。候補と当てはまりは src/core/search.ts で決める。
// 文字は Preact が文字として入れる(HTML として解釈しない)。
import { useState } from "preact/hooks";
import { addKeyword, suggestions } from "../../core/search";
import type { Keyword, KeywordKind, Searchable } from "../../core/search";
import type { SavedSearchSaveOutcome } from "./api";

const KIND_LABELS: Record<KeywordKind, string> = {
  assignee: "担当者",
  milestone: "マイルストーン",
  tag: "タグ",
};

const LISTBOX_ID = "search-candidates";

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
  onSave?:
    ((name: string, keywords: readonly Keyword[]) => Promise<SavedSearchSaveOutcome>) | undefined;
}

function tipOf(
  tips: ReadonlyMap<string, string> | undefined,
  keyword: Keyword,
): string | undefined {
  return keyword.kind === "milestone" ? tips?.get(keyword.value) : undefined;
}

export function SearchBox({ tasks, milestoneTips, keywords, onChange, onSave }: SearchBoxProps) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const candidates = suggestions(tasks, text);
  const open = candidates.length > 0;
  const current = open ? Math.min(active, candidates.length - 1) : -1;

  const choose = (keyword: Keyword) => {
    onChange(addKeyword(keywords, keyword));
    setText("");
    setActive(0);
  };

  const save = async () => {
    if (onSave === undefined) return;
    setSaving(true);
    setSaveError("");
    const outcome = await onSave(saveName, keywords);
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

  return (
    <div class="search">
      <input
        type="text"
        role="combobox"
        aria-label="担当者、マイルストーン、タグで絞る"
        placeholder="担当者、マイルストーン、タグで絞る"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={LISTBOX_ID}
        aria-activedescendant={current >= 0 ? `${LISTBOX_ID}-${String(current)}` : undefined}
        value={text}
        onInput={(event) => {
          setText(event.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && open) {
            event.preventDefault();
            setActive((current + 1) % candidates.length);
          } else if (event.key === "ArrowUp" && open) {
            event.preventDefault();
            setActive((current - 1 + candidates.length) % candidates.length);
          } else if (event.key === "Enter") {
            // 候補がないときの Enter は何もしない
            event.preventDefault();
            const chosen = candidates[current];
            if (chosen !== undefined) choose(chosen);
          } else if (event.key === "Escape") {
            setText("");
          }
        }}
      />
      {open && (
        <ul id={LISTBOX_ID} role="listbox" aria-label="候補" class="search-candidates">
          {candidates.map((candidate, index) => (
            <li
              key={`${candidate.kind}\u0000${candidate.value}`}
              id={`${LISTBOX_ID}-${String(index)}`}
              role="option"
              aria-selected={index === current}
              class={index === current ? "active" : undefined}
              title={tipOf(milestoneTips, candidate)}
              // 入力欄のフォーカスを外さずに選ぶため、click でなく mousedown で決める
              onMouseDown={(event) => {
                event.preventDefault();
                choose(candidate);
              }}
            >
              {keywordText(candidate)}
            </li>
          ))}
        </ul>
      )}
      {!open && text.trim() !== "" && (
        <p class="search-none" role="status">
          候補はありません
        </p>
      )}
      {keywords.length > 0 && (
        <ul class="keywords" aria-label="キーワード">
          {keywords.map((keyword) => (
            <li key={`${keyword.kind}\u0000${keyword.value}`} class="keyword">
              <span class="keyword-text" title={tipOf(milestoneTips, keyword)}>
                {keywordText(keyword)}
              </span>
              <button
                type="button"
                aria-label={`キーワード「${keywordText(keyword)}」を外す`}
                onClick={() => {
                  onChange(keywords.filter((k) => k !== keyword));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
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
