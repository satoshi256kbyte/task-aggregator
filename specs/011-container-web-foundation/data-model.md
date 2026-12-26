# Data Model: コンテナで動く Web アプリの土台

テーブルの意味は [docs/データ構造.md](../../docs/データ構造.md#設定sqlite) と
[docs/製品のデータ.md](../../docs/製品のデータ.md) が決めている。ここには、この機能の `0001_init.sql` の形だけを書く。
課題の控えのテーブルは、課題の画面の機能で足す。

## テーブル

| テーブル | 列 | 備考 |
| --- | --- | --- |
| `schema_migrations` | `version`(整数、主キー)、`applied_at`(文字列、ISO 8601) | 適用したマイグレーション |
| `settings_meta` | `id`(整数、主キー、1だけ)、`revision`(整数、既定 0) | 1行だけ。保存のたびに 1 増える |
| `projects` | `id`(整数、主キー)、`position`(整数)、`name`(文字列)、`key`(文字列、なくてもよい) | 案件。名前とキーの重なりは、DB の制約にしない |
| `project_sources` | `project_id`(`projects` を指す)、`position`、`url`、`start_field`、`due_field`、`csv`(後ろの3つはなくてもよい) | 取得元。主キーは `project_id` と `position` |
| `credentials` | `position`(整数、主キー)、`url_prefix`、`service`(なくてもよい)、`token_env` | トークンの値の列は作らない |
| `members` | `id`(整数、主キー)、`position`、`name` | 担当者。名前の重なりは、DB の制約にしない |
| `member_accounts` | `member_id`(`members` を指す)、`position`、`account` | 担当者の表記。主キーは `member_id` と `position` |

- 名前、キー、`url_prefix` の重なりを DB の制約にしないのは、DB を直接書き換えられたとき、
  読む側が「重なったら上を残し、下は使わずに通知する」([docs/データ構造.md](../../docs/データ構造.md))と決めているため。重なりの検査は、保存の検査で行う。
- 外部キーは `ON DELETE CASCADE`。設定の保存は、6つのテーブルを消してから入れ直す。同じトランザクションの中で行う。
- 文字列の上限(名前 100 文字、キー 32 文字、各 4096 文字)は、保存の検査で行う。DB には `CHECK` を置かない。

```mermaid
erDiagram
  projects ||--o{ project_sources : "取得元"
  members ||--o{ member_accounts : "表記"
  settings_meta {
    int id PK
    int revision
  }
  schema_migrations {
    int version PK
    text applied_at
  }
  projects {
    int id PK
    int position
    text name
    text key
  }
  project_sources {
    int project_id PK
    int position PK
    text url
    text start_field
    text due_field
    text csv
  }
  credentials {
    int position PK
    text url_prefix
    text service
    text token_env
  }
  members {
    int id PK
    int position
    text name
  }
  member_accounts {
    int member_id PK
    int position PK
    text account
  }
```

## 型(`src/core/messages.ts` に足す)

| 型 | 中身 |
| --- | --- |
| `SettingsDocument` | `{ projects, credentials, members }`。形は [docs/データ構造.md](../../docs/データ構造.md#設定sqlite) の JSON |
| `SettingsResponse` | `SettingsDocument` に `revision`(整数)を足したもの。`GET` の応答と、`PUT` の 200 の本文 |
| `SettingsPutRequest` | `SettingsResponse` と同じ形。`revision` は、読んだときの値 |
| `ConflictResponse` | `{ revision }`。409 の本文 |
| `ValidationErrorResponse` | `{ errors: { path, code }[] }`。422 の本文。`path` は `projects[1].sources[0]` の形、`code` は既存の検査(`settings-draft.ts`)の種類の名前。入力した文字列は入れない |
| `ErrorResponse` | `{ error: "not-found" \| "internal-error" }`。404 と 500 の本文。403、413、415 は本文が空 |

## 状態の移り変わり

| 状態 | 起こること |
| --- | --- |
| ボリュームが空 | 起動で `app.db` を作り、`0001_init.sql` を当てる。`settings_meta` は `revision` 0、ほかは空 |
| DB の版が古い | 未適用のマイグレーションを順に当てる。設定の中身は変えない |
| DB の版がアプリより新しい | 何も書かずに、理由を出して終わる(FR-008) |
| 保存(`PUT`) | `revision` が合い、検査を通れば、6つを入れ直し、`revision` を 1 増やす |
| 保存(`revision` が違う) | 何も書かず、409 と今の `revision` を返す |
| 保存(検査で落ちた) | 何も書かず、422 と、落ちたもの全部を返す |
