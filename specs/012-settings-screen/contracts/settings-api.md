# Contract: 設定の HTTP API

経路、役目、応答の形は [docs/画面構成.md](../../../docs/画面構成.md#http-api) が決めている(設計 PR #74)。
同じ内容を2か所に書かないため、ここには書かない。この機能が守ることだけを書く。

- どの経路も、Host と Origin の検査と認証スロットを通る。`PUT` は `Content-Type: application/json` だけを受け付ける(415)。
- `PUT` は、版の確認を検査より先にする。版が違う要求の中身は、検査しない([data-model.md](../data-model.md#状態の変わり方))。
- 間違い(422)の `code` は、[data-model.md](../data-model.md#検査) の表の名前(既存の `IssueKind`)だけを使う。
- 本文の大きさの上限(8 MiB)を超える要求は、検査の前に断る(413)。各表の行数などの上限は、検査が 422(`shape`)で断る。
- `GET /api/env-presence` は、名前を受け取らない。
