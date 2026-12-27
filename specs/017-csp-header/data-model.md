# Data Model: Web の CSP ヘッダー

この機能は永続データを追加しない。

## HTML 応答のセキュリティヘッダー

| 項目 | 内容 |
| --- | --- |
| ヘッダー名 | `Content-Security-Policy` |
| 対象 | Content-Type が `text/html` の HTTP 応答 |
| 値 | `default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; img-src 'self'; connect-src 'self'` |

## ガントの表示属性

| 属性 | 値 | 用途 |
| --- | --- | --- |
| `data-left` | 0〜100 の数値文字列 | 棒、遅れ表示、今日の線の左位置 |
| `data-width` | 0〜100 の数値文字列 | 棒の幅 |
| `data-right` | 0〜100 の数値文字列 | 右側へ寄せる遅れ表示の右位置 |

値は既存の `percent` で有限値かつ0〜100へ丸める。
CSS は typed `attr()` をパーセント値として解釈する。
