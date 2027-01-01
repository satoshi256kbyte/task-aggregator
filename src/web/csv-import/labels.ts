// CSV の取り込みの画面の文言(docs/機能-CSVの一括取り込み.md)。ファイルの名前、取得元の名前は、ここには入れない。
import type { CsvFailureReason, CsvFileState } from "../../core/messages";
import type { UploadErrorCode } from "../../core/csv-import";

export const STATE_LABEL: Record<CsvFileState, string> = {
  queued: "待ち",
  reading: "読み中",
  waiting: "選択待ち",
  imported: "取り込み済み",
  failed: "失敗",
  ignored: "取り込まない",
  superseded: "使わなかった",
  older: "古いので取り込まなかった",
  expired: "選ばれなかった",
};

export const REASON_LABEL: Record<CsvFailureReason, string> = {
  unreadable: "読めません",
  "bad-format": "形が違います",
  "too-large": "大きすぎます",
  "too-many-rows": "行が多すぎます",
  "no-key": "プロジェクトキーが分かりません",
  "write-failed": "書き込みに失敗しました",
};

export const SUPERSEDED_NOTE = "同じ取得元の新しい CSV があるので使いませんでした";
export const OLDER_NOTE = "控えの方が新しいので取り込みませんでした";
export const EXPIRED_NOTE = "選ばれなかったので取り込みませんでした";

export const REJECT_LABEL: Record<Exclude<UploadErrorCode, "bad-modified">, string> = {
  "not-csv": "CSV ではありません",
  "too-large": "大きすぎます(1個10 MB まで)",
  "too-many": "数が多すぎます(50個、合計100 MB まで)",
};

/** 大きさの表示 */
export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
