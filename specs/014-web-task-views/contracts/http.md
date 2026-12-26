# Contract: 課題の画面の HTTP API の差分

経路と役目は [docs/画面構成.md](../../../docs/画面構成.md#http-api) が決めている。
013 の [contracts/http.md](../../013-web-task-board/contracts/http.md) からの差分だけを書く。

- 範囲のない `GET /api/state` の応答に `cacheRebuilt`(真偽値)を足す。この起動でマイグレーションが控えを作り直したときだけ真。
- 範囲のある `GET /api/state` のタスクに、`tags` と `milestones` を足す。
- ほかの経路は変えない。
