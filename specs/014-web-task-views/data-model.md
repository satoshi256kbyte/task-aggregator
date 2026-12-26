# Data Model: Web の課題の画面の見せ方の切り替え

型の正本は [docs/データ構造.md](../../docs/データ構造.md)。ここには、この機能の差分だけを書く。

## 型

| 型 | 差分 |
| --- | --- |
| `Task` | `tags: string[]`、`milestones: string[]` を足す |
| `TaskView`(`BoardTask`) | `tags` と `milestones` を送る(検索の候補と当てはまりのため) |
| `NavResponse` | `cacheRebuilt: boolean` を足す(設計 PR) |
| `Keyword` | `{ kind: "assignee" \| "milestone" \| "tag"; value: string }`。画面の中だけ |

## テーブル(`0003_cache_tags.sql`)

- 控えの7つのテーブル(`source_cache`、`tasks`、`task_tags`、`task_assignees`、`task_milestones`、`task_refs`、`refetch_progress`)を消して、
  同じ形で作り直す。形は `0002` と同じ。中身を空にするのが目的(古い控えにタグとマイルストーンがないため)。
- 設定のテーブルは触らない。

## 画面の中の状態(保存しない)

| 状態 | 既定 |
| --- | --- |
| 見せ方 | ガント |
| イナズマ線 | あり |
| 札の絞り込み、並び | なし、期限の順 |
| 検索のキーワード | なし |
