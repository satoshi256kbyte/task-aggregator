# Data Model: ダッシュボードでの設定の編集

保存先のテーブルは [docs/データ構造.md](../../docs/データ構造.md#テーブル) が決めている。新しいテーブルは足さない。
ここには、サーバーと画面の間の型と、検査の決まりを書く。

## 型(`src/core/messages.ts`)

| 型 | 項目 | 決まり |
| --- | --- | --- |
| `Settings` | `revision`、`projects`、`credentials`、`members` | `GET` が返し、`PUT` が受ける(`PUT` の `revision` は、読んだときの値) |
| `Project` | `name`、`key?`、`sources` | `sources` は1つ以上。URL の文字列か `SourceObject` |
| `SourceObject` | `url`、`startField?`、`dueField?`、`csv?` | `csv` は Backlog の URL だけ |
| `Credential` | `urlPrefix`、`service?`、`tokenEnv` | トークンの値の項目はない |
| `Member` | `name`、`accounts` | `accounts` は表記の配列 |
| `SettingsIssue`(既存) | `path`、`kind` | API では `kind` を `code` の名前で返す。`path` は `projects[1].sources[0]` の形 |
| `EnvPresence` | `entries` | 名前から `true`/`false` への配列。値は入らない |

## 検査

検査は、既存の `validateDraft` の決まりのとおり。新しく足す検査はない。`code` は、既存の `IssueKind` の名前を使う。

| 対象 | 決まり | `code` |
| --- | --- | --- |
| 形、大きさ | 型が違う、必須の項目がない、各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字まで | `shape` |
| `projects[].name` | 1〜100文字。案件の間で重ならない | `name-length`、`name-duplicate` |
| `projects[].key` | 英大文字、数字、`_` で1〜32文字。案件の間で重ならない | `key-format`、`key-duplicate` |
| `sources` | 1つ以上。URL の形は [docs/データ構造.md](../../docs/データ構造.md#projects) のとおり | `sources-empty`、`url-shape` |
| `csv` | Backlog の URL だけ。絶対パス。末尾が `.csv`。ファイルは開かない | `csv-place` |
| `credentials[].urlPrefix` | `/` で終わる。同じ行が2つあれば断る | `prefix-format`、`prefix-duplicate` |
| `credentials[].service` | `backlog`、`github`、`gitlab`、または空。デフォルトにないホストでは必須 | `service-unknown`、`service-required` |
| `credentials[].tokenEnv` | 英大文字、数字、`_` | `env-format` |
| `members` | 名前は、ほかの人と重ならない。表記は1つ以上で、空でない | `name-duplicate`、`accounts-empty`、`account-blank` |

- 間違いが1つでもあれば、何も書かない。間違いは、見つかった分をすべて返す(最初の1つで止めない)。
- 返す `path` と `code` に、入力の文字列は入れない。
- `GET /api/env-presence` の `too-many` だけは、この表にない。この機能で `IssueKind` に足す。

## 状態の変わり方

```text
読む(GET) ── revision N ──▶ 画面の下書き ── 保存(PUT, revision N)
                                              ├ N が今の版と同じ、検査を通る → 書く、revision は N+1 → 200
                                              ├ N が今の版と違う              → 書かない → 409(今の版を返す)
                                              └ 検査で落ちる                  → 書かない → 422(間違いの一覧)
```

版の違いの確認は、検査より先にする。版が違う要求の中身は、検査しない。
