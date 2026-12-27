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

- Decision: ガントの動的な位置と幅を `data-left`、`data-width`、`data-right` 属性に入れ、CSS の typed `attr()` でパーセント値として読む。JSX の `style` 属性は削除する。
- Rationale: `style-src-attr 'none'` を維持しながら、ガントの見た目に必要な数値を保持できる。文字列を HTML として解釈せず、数値を範囲内に丸める既存の `percent` を引き続き使う。
- Alternatives considered: CSP の `style-src-attr 'unsafe-inline'` はインライン禁止に反する。CSS クラスの全組み合わせは位置が連続値のため現実的でない。CSSOM も実質的に同じスタイル属性または追加の複雑な同期処理になるため採らない。

## R5: E2E の違反検知

- Decision: 新しい Playwright E2E で `page.on("console")` の `securitypolicyviolation` と `page.on("pageerror")` を集め、ガント、一覧、バーンダウン、設定の操作後に0件を確認する。
- Rationale: ブラウザーが CSP を実際に適用した結果を、表示経路ごとに検証できる。
  `console` の CSP メッセージはブラウザー依存の文言を比較せず、違反イベントまたは CSP を含む
  error の件数を比較する。
- Alternatives considered: HTML を文字列検索するだけではブラウザーの適用結果を確かめられないため、E2E の代わりにはしない。
