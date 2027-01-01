// 名寄せの開始、保存、やめる操作と、選んだ件数の知らせ(docs/画面構成.md「課題の画面」)。
export interface NameMatchingBarProps {
  active: boolean;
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
    <div class="name-matching-bar" role="group" aria-label="担当者の名寄せ">
      <p class="name-matching-status" role="status">
        {`名寄せ中です。選んでいる担当者名は${String(choiceCount)}件です(表記 ${String(spellingCount)}件)`}
      </p>
      <button type="button" disabled={choiceCount === 0} onClick={onSave}>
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
