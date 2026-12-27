# Data Model: Web の CSP ヘッダー

この機能は永続データを追加しない。

## HTML 応答のセキュリティヘッダー

| 項目 | 内容 |
| --- | --- |
| ヘッダー名 | `Content-Security-Policy` |
| 対象 | Content-Type が `text/html` の HTTP 応答 |
| 値 | `default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; img-src 'self'; connect-src 'self'` |
