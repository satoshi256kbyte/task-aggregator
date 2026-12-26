// 取得元ごとの失敗と、取りきれていないことの行(docs/画面構成.md「エラー」)。文は種類から作り、URL は持たない。
import { describeSourceError } from "../../core/errors";
import type { SourceStatus } from "../../core/messages";
import { reviewFailedNote } from "../../core/messages";

function linesOf(source: SourceStatus): string[] {
  const lines: string[] = [];
  if (source.error !== null) {
    lines.push(describeSourceError({ sourceLabel: source.sourceLabel, ...source.error }));
  }
  if (source.incomplete === true) {
    lines.push(
      source.incompleteWaitMinutes === undefined
        ? `${source.sourceLabel}: 取りきれていません。全部取り直すを押すと、最後まで取れます`
        : `${source.sourceLabel}: 取りきれていません。あと ${String(source.incompleteWaitMinutes)} 分ほど待って更新を押すか、全部取り直すを押してください`,
    );
  }
  if (source.comments !== undefined) {
    lines.push(
      `${source.sourceLabel}: コメントを取りきれていません。もう一度更新を押すと、続きから読みます`,
    );
  }
  if (source.reviewFailed === true) lines.push(reviewFailedNote(source.sourceLabel));
  return lines;
}

export function Problems({ sources }: { sources: readonly SourceStatus[] }) {
  const lines = sources.flatMap(linesOf);
  if (lines.length === 0) return null;
  return (
    <ul class="problems" aria-label="取得元の知らせ">
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}
