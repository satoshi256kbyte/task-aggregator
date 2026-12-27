# Research: Web の CSP ヘッダー

## R1: HTML 応答へヘッダーを付ける位置

- Decision: `src/server/app.ts` の共通ミドルウェアで、ルート処理後に Content-Type が `text/html` の応答へ CSP を付ける。
- Rationale: `/` と SPA のフォールバック経路を一つの実装で受け、API、MCP、healthz、アセットを本文や Content-Type の変更なしで除外できる。
- Alternatives considered: `staticRoutes` の各ハンドラーで個別に付ける案は、HTML 経路の追加時に
  漏れやすいため採らない。すべての応答へ付ける案は、要求した「HTML 応答だけ」の範囲を超えるため採らない。

## R2: CSP の値

- Decision: `default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none';
  img-src 'self'; connect-src 'self'`。
- Rationale: docs/セキュリティ.md の決まりをそのまま表し、style 属性のインライン実行を明示的に拒否する。nonce や `unsafe-inline` は不要。
- Alternatives considered: `style-src-attr 'unsafe-inline'` は docs のインライン禁止に反するため採らない。
  `font-src`、`manifest-src` などは現状の HTML が読み込まないため追加しない。

## R3: Vite の HTML

- Decision: Vite 設定は変更しない。
- Rationale: `pnpm run build:web` の結果を確認した。`dist/web/index.html` は `/assets/*.js` と
  `/assets/*.css` を参照し、インラインの script/style はなかった。
- Alternatives considered: HTML プラグインで外部化する案は、現状の成果物に必要ない。

## R4: 動的な位置の表現

- Decision: ガントの動的な位置と幅は、いまのまま Preact のオブジェクトの `style` で入れる。
- Rationale: Preact は、オブジェクトの `style` を `element.style` のプロパティ(CSSOM)で入れる。
  CSP 3 の `style-src-attr` が止めるのは、HTML の中の `style="..."` と `setAttribute("style", ...)` で、CSSOM の代入は止めない。
  E2E で、CSP の下でもガントの棒の幅が 0 にならず、違反が出ないこと、文字の `style` 属性は違反になることを確かめた。
- Alternatives considered: CSP の `style-src-attr 'unsafe-inline'` はインライン禁止に反する。
  `data-*` 属性と CSS の typed `attr()` は、Chromium 133 より前と、ほかのブラウザーで動かず、棒の位置がなくなるので採らない。
  CSS クラスの全組み合わせは、位置が連続値なので現実的でない。

## R5: E2E の違反検知

- Decision: 新しい Playwright E2E で `page.on("console")` の `securitypolicyviolation` と `page.on("pageerror")` を集め、ガント、一覧、バーンダウン、設定の操作後に0件を確認する。
- Rationale: ブラウザーが CSP を実際に適用した結果を、表示経路ごとに検証できる。
  `console` の CSP メッセージはブラウザー依存の文言を比較せず、違反イベントまたは CSP を含む
  error の件数を比較する。
- Alternatives considered: HTML を文字列検索するだけではブラウザーの適用結果を確かめられないため、E2E の代わりにはしない。
