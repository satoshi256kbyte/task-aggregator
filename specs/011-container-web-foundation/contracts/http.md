# Contract: HTTP の形

この機能が出す経路だけを書く。経路全体と本文の形は [docs/画面構成.md](../../docs/画面構成.md#http-api) に従い、ここには書き写さない。
断り方の決まり(403、415)は [docs/セキュリティ.md](../../docs/セキュリティ.md#ネットワークの守り)、422 と 413 の形は
[docs/画面構成.md](../../docs/画面構成.md#http-api) にある(設計 PR #75、#76 と、空の本文の設計 PR)。

## 処理の順

`/healthz` → `Host/Origin ガード` → `Content-Type の検査(POST と PUT)` → `認証スロット` → ルート。

## 経路

| 経路 | 方法 | 検査 | 成功 | 失敗 |
| --- | --- | --- | --- | --- |
| `/healthz` | GET | なし(ガードの前) | 200、本文なし | - |
| `/api/settings` | GET | ガード、認証 | 200、`SettingsResponse` | 403(ガード) |
| `/api/settings` | PUT | ガード、`application/json`、認証、本文の大きさ | 200、`SettingsResponse` | 403、415、413(8 MiB を超える)、409(`revision` 違い)、422(検査) |
| `/api/*` の知らない経路 | 全部 | ガード、認証 | - | 404、`{ "error": "not-found" }` |
| `/assets/*` | GET | ガード、認証 | 200、静的ファイル | 404 |
| それ以外の `GET` | GET | ガード、認証 | 200、`index.html`(画面の枠が、見つからないことを出す) | - |
| それ以外の方法(`POST` など) | - | ガード、`Content-Type` | - | 415(`Content-Type` が違う)、それ以外は 404 |

## 断り方

| 原因 | 状態 | 本文 |
| --- | --- | --- |
| 許可リストにない `Host` | 403 | 空 |
| 許可リストにない `Origin` | 403 | 空 |
| `GET`、`HEAD`、`OPTIONS` 以外(`POST`、`PUT` など)で、`Content-Type` が `application/json` でない | 415 | 空 |
| `PUT /api/settings` の本文が 8 MiB を超える | 413 | 空(読み込む前に断る) |
| 検査で落ちた | 422 | `{ "errors": [{ "path": "projects[0].key", "code": "key-duplicate" }] }`。`code` は既存の検査の種類の名前 |

- 断る本文に、要求の値(`Host`、`Origin`、本文)を入れない。
- 予期しない失敗は 500 と `{ "error": "internal-error" }`。スタックと文は返さず、ログにだけ出す(トークンの値は消す)。
- 断ったときは、設定を変えない。

## ヘッダー

- 画面と API の応答に `Cache-Control: no-store` を付ける(設定の応答を、別のタブが古いまま使わないため)。静的ファイル(`/assets/*`)は、ファイル名にハッシュが入るので、長く持たせてよい。
- `X-Content-Type-Options: nosniff` を付ける。
