// 処理中の印と、描き直すかの確認(docs/画面構成.md「更新の様子」、設計 PR #90)。
// 確認は alertdialog にせず、上の帯の status で出す。利用者の操作を止めないため。
import type { RefreshStatus as Status, SourceStatus } from "../../core/messages";
import { describeSourceError } from "../../core/errors";

export interface RefreshStatusProps {
  status: Status;
  /** 終わって、課題が変わっていて、まだ描き直していない */
  pending: boolean;
  /** 「あとで」を選んだ */
  postponed: boolean;
  sources: readonly SourceStatus[];
  onRedraw: () => void;
  onPostpone: () => void;
}

function labelOf(sources: readonly SourceStatus[], key: string): string {
  return sources.find((s) => s.sourceKey === key)?.sourceLabel ?? key;
}

export function RefreshStatus({
  status,
  pending,
  postponed,
  sources,
  onRedraw,
  onPostpone,
}: RefreshStatusProps) {
  if (status.running) {
    return (
      <p class="refreshing" role="status">
        {`更新中 ${String(status.done)}/${String(status.total)}`}
      </p>
    );
  }
  if (!pending) return null;
  if (postponed) {
    return (
      <p class="redraw-later" role="status">
        <button type="button" onClick={onRedraw}>
          描き直す
        </button>
      </p>
    );
  }
  return (
    <div class="redraw" role="status">
      <p>新しい内容があります。描き直しますか</p>
      {status.failed.length > 0 && (
        <ul aria-label="失敗した取得元">
          {status.failed.map((f) => (
            <li key={f.sourceKey}>
              {describeSourceError({ sourceLabel: labelOf(sources, f.sourceKey), kind: f.kind })}
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onRedraw}>
        描き直す
      </button>
      <button type="button" onClick={onPostpone}>
        あとで
      </button>
    </div>
  );
}
