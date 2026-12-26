# Data Model: Web の課題の画面

テーブルの意味と列は [docs/データ構造.md](../../docs/データ構造.md#控えsqlite) が決めている。ここには、この機能の `0002_cache.sql` と型の差分だけを書く。

## テーブル(`0002_cache.sql`)

| テーブル | 主キー | 備考 |
| --- | --- | --- |
| `source_cache` | `cache_key` | `fetched_at`、`complete`、`comments_since` |
| `tasks` | `cache_key`、`id` | 共通のタスクの列、`review_approval`、`review_ci`、`review_conflict`、`seen_in_refetch` |
| `task_tags` | `cache_key`、`task_id`、`tag` | この機能では書かない(検索の機能で書く) |
| `task_assignees` | `cache_key`、`task_id`、`assignee` | `position` で並びを持つ。この機能で書く |
| `task_milestones` | `cache_key`、`task_id`、`milestone` | `position` で並びを持つ。この機能では書かない(検索の機能で書く) |
| `task_refs` | `cache_key`、`task_id`、`ref`、`from_comment` | `from_comment` は 0 か 1 |
| `refetch_progress` | `cache_key` | `started_at`、`next`、`stream` |

- `tasks`、`task_tags`、`task_assignees`、`task_milestones`、`task_refs`、`refetch_progress` は、
  `source_cache` を `cache_key` で指し、`ON DELETE CASCADE`。
- トークンの値の列はない。題名のほかの本文とコメントの文の列もない。

## 型(`src/core/messages.ts`)

| 型 | 中身 |
| --- | --- |
| `NavProject` | 案件の名前、サービスごとの取得元(キー、名前、URL、前回失敗したか) |
| `NavResponse` | `projects: NavProject[]`、`missingConnections: string[]`(取得元のない案件の名前) |
| `BoardState` | 既存の `StateMessage` から `type` と `openSeq` を除き、タスクに `openUrl?` を、全体に `refresh`(`RefreshStatus`)を足したもの |
| `RefreshStatus` | `running`、`done`、`total`、`generation`、`finishedAt`、`failed`(取得元のキーと理由の種類) |
| `Task` | `assignee` を `assignees: string[]` にする(docs/データ構造.md) |

## 状態の移り変わり

| 状態 | 起こること |
| --- | --- |
| 一度も取っていない取得元 | `source_cache` の行がない。画面は「更新を押してください」 |
| 更新(裏) | `running` を真にして 202。対象の取得元ごとに、統合した結果を1トランザクションで入れ直し、`done` を増やす。失敗した取得元は書かない |
| 更新が終わった | `running` を偽に、`finishedAt` を入れる。課題が変わっていれば `generation` を増やす |
| 全部取り直し(途中) | タスクに `seen_in_refetch` の印、`refetch_progress` に続き |
| 全部取り直し(最後まで) | 印のないタスクを消し、印を 0 に、`refetch_progress` の行を消す |
