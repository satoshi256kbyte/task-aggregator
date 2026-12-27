# CSP ヘッダー契約

## HTML 応答

`GET /` や SPA の画面経路が返す HTML 応答には、次の値を持つ
`Content-Security-Policy` ヘッダーを付ける。

```text
default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; img-src 'self'; connect-src 'self'
```

`style-src-attr 'none'` により、HTML の `style` 属性は許可しない。

## 対象外

JSON API、MCP、`/healthz`、`/assets/*` の応答は、CSP の追加対象ではない。
既存の応答本文、Content-Type、キャッシュヘッダーを保つ。
