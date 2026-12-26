# Contract: 設定の HTTP API

経路と役目は [docs/画面構成.md](../../../docs/画面構成.md#http-api) が決めている。ここには、応答の形を書く。
どの経路も、Host と Origin の検査と認証スロットを通る。`PUT` は `Content-Type: application/json` だけを受け付ける。

## `GET /api/settings`

| 状態 | 本文 |
| --- | --- |
| 200 | `Settings`([data-model.md](../data-model.md#型srccoremessagests)) |

## `PUT /api/settings`

要求の本文は `Settings`(`revision` は、読んだときの値)。

| 状態 | 本文 | 条件 |
| --- | --- | --- |
| 200 | 保存後の `Settings`(`revision` は 1 増える) | 版が同じで、検査を通った |
| 409 | `{ "revision": <今の版> }` | 版が違う。保存しない |
| 413 | 空 | 本文が大きすぎる(上限を超える前に断る) |
| 415 | 空 | `Content-Type` が `application/json` でない |
| 422 | `{ "errors": [{ "path": "/projects/0/key", "code": "duplicate" }] }` | 検査で落ちた。保存しない |

## `GET /api/env-presence`

名前は受け取らない。サーバーが、保存済みの設定から調べる名前を決める。

| 状態 | 本文 |
| --- | --- |
| 200 | `{ "entries": [{ "name": "GITHUB_TOKEN_A", "present": true }] }` |
| 422 | `{ "errors": [{ "path": "", "code": "too-many" }] }`(調べる名前が200件を超えるとき。調べない) |

- `present` は、値が空でないときだけ `true`。値は応答にもログにも出さない。
- キーのある案件があれば、`_<キー>` 付きの名前も `entries` に入る。
