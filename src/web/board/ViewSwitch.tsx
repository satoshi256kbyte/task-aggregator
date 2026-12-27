// ガントと一覧とバーンダウンチャートの切り替え(docs/画面構成.md「課題の画面」)。画面の中だけで切り替え、API は呼ばない。
export type BoardView = "gantt" | "list" | "burndown";

/** ページを開いたときの見せ方。状態は保存しないので、開くたびにこれへ戻る */
export const INITIAL_VIEW: BoardView = "gantt";

const VIEWS: readonly (readonly [BoardView, string])[] = [
  ["gantt", "ガント"],
  ["list", "一覧"],
  ["burndown", "バーンダウン"],
];

export function ViewSwitch({
  view,
  onChange,
}: {
  view: BoardView;
  onChange: (view: BoardView) => void;
}) {
  return (
    <div class="view-modes" role="group" aria-label="見せ方">
      {VIEWS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => {
            onChange(value);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
