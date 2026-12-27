# Contract: MCP のツール

入口は `POST /mcp`(Streamable HTTP、セッションなし、JSON の応答)。ツールと入出力の決まりは [docs/MCP.md](../../../docs/MCP.md) が正で、
ここにはこの機能の実装で決めた形だけを書く。

## list_projects

入力なし。

```json
{
  "projects": [
    {
      "name": "案件A",
      "key": "ACME",
      "sources": [{ "key": "github:github.com/org/repo", "service": "github", "label": "org/repo" }]
    }
  ]
}
```

`key` は、案件ごとのトークンを選ぶキーがあるときだけ入る。取得元の URL と、CSV のファイルの場所は入れない。

## list_tasks

| 入力 | 型 | 決まり |
| --- | --- | --- |
| `project` | 文字列 | 必須 |
| `service` | `"backlog"` か `"github"` か `"gitlab"` | 省略できる |
| `source` | 取得元のキー | 省略できる。`service` と一緒には使えない |
| `closed` | 真偽値 | 省略すると、完了したものも含む |
| `assignees`、`milestones`、`tags` | 文字列の配列 | それぞれ20件まで、1件100文字まで |
| `limit` | 整数 | 1〜200。既定は200 |
| `cursor` | 文字列 | 前の応答の `nextCursor` |

```json
{
  "projectName": "案件A",
  "tasks": [{ "id": "github:github.com/org/repo#1", "title": "…", "url": "https://github.com/org/repo/issues/1", "...": "…" }],
  "links": [{ "issueId": "…", "branchId": "…", "strength": "body" }],
  "sources": [{ "sourceKey": "…", "fetchedAt": "2026-12-27T00:00:00Z", "error": null, "complete": true }],
  "nextCursor": null
}
```

## get_task

入力: `id`(タスクの `id`)。出力: `{ "task": {…}, "projectName": "…", "source": {…} }`。

## get_source_status

入力: `project`。出力: `projectName` と `sources` の配列。取得元ごとに、`sourceKey`、`label`、`service`、`fetchedAt`、
`complete`、`error`、`comments`、`reviewFailed` を持つ。

## 失敗

`isError: true` と、`structuredContent` に次のどれか。外から来た文字列は入れない。

| `error` | とき |
| --- | --- |
| `not-found` | 知らない案件、取得元、サービス、`id` |
| `invalid-cursor` | 壊れた `cursor`、入力が違う `cursor`、控えが変わったあとの `cursor` |
| `invalid-input` | `list_tasks` で、`service` と `source` を一緒に渡した |

入力の型と上限の外れは、SDK が入力の検査で断る。
