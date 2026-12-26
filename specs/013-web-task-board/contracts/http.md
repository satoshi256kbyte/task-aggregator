# Contract: 課題の画面の HTTP API

経路と役目は [docs/画面構成.md](../../../docs/画面構成.md#http-api) が決めている。ここには、この機能が守ることだけを書く。

- どの経路も、011 の Host と Origin の検査、`Content-Type` の検査、認証スロットを通る。
- `GET /api/state`:
  - 範囲のクエリ(`project`、任意で `service` か `source`)があれば、その案件の状態を返す。知らない案件や取得元は 404。
  - 範囲のクエリがなければ、`NavResponse`(案件の一覧)だけを返す。
  - 外へ通信しない。タスクに、条件を満たすときだけ `openUrl` を付ける。参照(`refs`、`commentRefs`)と元の担当の表記は返さない。
- `POST /api/refresh`: 本文 `{ "project": <名前>, "service"?: <サービス>, "source"?: <キー> }`。見せている範囲の取得元の更新を裏で始め、
  202 と `RefreshStatus` を返す。知らない案件や取得元は 404。更新中なら 409(本文は空)。
  JSON でない本文、`project` が文字列でない本文、`service` と `source` の両方がある本文は、
  422(`{ "errors": [{ "path": <場所>, "code": "shape" }] }`)。
- `POST /api/refetch`: 本文 `{}`。全部の案件の取得元の取り直しを裏で始め、202 と `RefreshStatus` を返す。更新中なら 409(本文は空)。
- `GET /api/refresh`: 200 と `RefreshStatus`。控えを読まず、外へ通信しない。
- 失敗は、終わったあとの `RefreshStatus` の `failed`(取得元のキーと理由の種類)と、`state` の取得元ごとの `error`(種類と HTTP の状態の番号だけ)で伝える。
