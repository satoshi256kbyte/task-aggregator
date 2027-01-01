// 名寄せの開始、種類の選択、保存、やめる操作と、選んだ件数の知らせ(docs/画面構成.md「課題の画面」)。
import type { MatchingKind } from "./AssigneeNames";

const KIND_LABELS: Record<MatchingKind, { label: string; noun: string }> = {
  assignee: { label: "担当者", noun: "担当者名" },
  milestone: { label: "マイルストーン", noun: "マイルストーン名" },
};

export interface NameMatchingBarProps {
  active: boolean;
  kind: MatchingKind;
  onKind: (kind: MatchingKind) => void;
  /** 保存できる最小の表記の件数。担当者は1、マイルストーンは組に2つ以上要るので2 */
  minSpellings: number;
  /** バーンダウンでは始められない。始めたあとに切り替えたときは、保存とやめるは残す */
  canStart: boolean;
  choiceCount: number;
  spellingCount: number;
  /** 書けなかったときなどの知らせ。値は入れない */
  note: string;
  onStart: () => void;
  onSave: () => void;
  onCancel: () => void;
}

export function NameMatchingBar({
  active,
  kind,
  onKind,
  minSpellings,
  canStart,
  choiceCount,
  spellingCount,
  note,
  onStart,
  onSave,
  onCancel,
}: NameMatchingBarProps) {
  if (!active) {
    return canStart ? (
      <button type="button" class="name-matching-start" onClick={onStart}>
        名寄せ
      </button>
    ) : null;
  }
  return (
    <div class="name-matching-bar" role="group" aria-label={`${KIND_LABELS[kind].label}の名寄せ`}>
      <div role="radiogroup" aria-label="名寄せの種類" class="name-matching-kind">
        {(Object.keys(KIND_LABELS) as MatchingKind[]).map((k) => (
          <label key={k}>
            <input
              type="radio"
              name="name-matching-kind"
              checked={kind === k}
              onChange={() => {
                onKind(k);
              }}
            />
            {KIND_LABELS[k].label}
          </label>
        ))}
      </div>
      <p class="name-matching-status" role="status">
        {`名寄せ中です。選んでいる${KIND_LABELS[kind].noun}は${String(choiceCount)}件です(表記 ${String(spellingCount)}件)`}
      </p>
      <button type="button" disabled={spellingCount < minSpellings} onClick={onSave}>
        名寄せを保存
      </button>
      <button type="button" onClick={onCancel}>
        名寄せをやめる
      </button>
      {note !== "" && (
        <p class="name-matching-note" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}
