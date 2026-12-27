# Data Model: MCP で案件と課題を読む

控えと設定の形は変えない。マイグレーションはない。

| 型 | 置き場所 | 中身 |
| --- | --- | --- |
| `McpReader` | `src/mcp/reader.ts` | MCP が使う読む関数の口。`projects()` と `board(query)`。`src/server/app.ts` が画面と同じ関数で作る |
| `McpTask` | `src/mcp/tasks.ts` | 画面へ送るタスクから `assigneeTip` を外し、`openUrl` のクエリとフラグメントを外して `url` にしたもの |
| `McpCursor` | `src/mcp/cursor.ts` | 次の位置、入力の指紋、控えの `generation`。base64url の JSON |

保存するものはない。`cursor` も、サーバーは持たない。
