# Data Model: 課題の親子関係

## Task

既存の共通タスクに、親課題を指す値を追加する。

| 項目 | 型 | 制約 | 取得元 |
| --- | --- | --- | --- |
| `id` | `string` | サービス・取得元・番号で一意 | 既存 |
| `kind` | `TaskKind` | `issue`だけが親を持つ。PR/MRは`parentId = null` | 既存 |
| `service` | `Service` | `parentId`と同じサービスでなければならない | 既存 |
| `parentId` | `string \| null` | 同じサービス・同じ取得元の親課題ID。親なし、形式不正、取得対象外は`null` | Backlog API、Backlog CSV、GitHub REST(課題の応答の`parent_issue_url`) |

親IDは、親課題の詳細を含む本文やタイトルではなく、完全な`Task.id`で保存する。
親課題が現在の控えにないことはデータエラーにせず、表示木の段階で子課題を最上位に置く。

## Cache SQLite

`tasks`に`parent_id TEXT`を追加する。

- 主キーは従来どおり`cache_key, id`。
- `parent_id`は同じ`cache_key`の課題IDだけを受け付ける。DBの外部キー制約で親行の存在を強制しない。
- 親課題が欠損しても子課題を保存できるよう、`parent_id`はnullableにする。
- `0005_cache_parent.sql`でキャッシュのテーブル群を作り直し、既存の設定テーブルは変更しない。
- キャッシュ作り直し後は、更新ではなく全部取り直しを促す既存の通知を出す。

## Relation Tree

表示木は保存せず、`Task`と既存のPR/MRリンクから画面表示ごとに導出する。

```text
Root issue
├── child issue
│   └── linked pull request or merge request
└── linked pull request or merge request
```

| 値 | 説明 |
| --- | --- |
| `depth = 1` | 親課題、親が表示範囲にない課題、親子関係のない課題、トップレベルのPR/MR |
| `depth = 2` | 親課題に属する子課題 |
| `depth = 3` | 課題に直接つながるPR/MR |

- 同じサービス・同じ取得元の`issue`だけを親子にする。
- 親が表示範囲にない課題は、親を探す通信をせず、`depth = 1`にする。
- `hideChildren`が真なら、子課題とその下のPR/MRを非表示にする。表示中の課題に直接つながるPR/MRは残す。
- 循環はDFSなどの表示木構築時に検出し、循環を作る関係のうち課題IDの辞書順で後ろにある子から外す。
- 課題の階層は親課題と子課題の2つまでにする。孫にあたる課題は表示木に展開せず、最上位に置く。入力タスクは捨てない。
- `hideChildren`が隠すのは、親課題の下に並ぶ子課題だけで、親が見えないために最上位に出ている子課題は隠さない。

## Sorting

- 既定の並びは既存の課題並びを使う。
- 列見出しで並べる場合は、最上位の課題と同じ親の子課題に同じ比較関数を使う。
- 同じ比較値の課題は`id`で安定化する。
- PR/MRは直接つながった課題の下で`id`昇順にし、課題の親子順を壊さない。

## Progress Counting

- バーンダウン、進捗横棒は、現在表示対象の`issue`タスク全件を入力にする。
- `hideChildren`、表示木の深さ、PR/MRのリンク有無は集計対象を変更しない。
- PR/MRは従来どおり集計しない。
