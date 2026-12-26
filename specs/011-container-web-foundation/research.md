# Research: コンテナで動く Web アプリの土台

調べた日: 2026-12-26。決めは [plan.md](plan.md)、作り方は [docs/](../../docs/README.md) に従う。

## R1 better-sqlite3 は Node 26 のイメージで、コンパイルなしに動くか

- Decision: 動く。実行の段でコンパイルの道具は要らない。
- Rationale: `better-sqlite3` 13.2.0 の npm パッケージには、`prebuilds/` にビルド済みのバイナリが入っている
  (`linux-x64`、`linux-arm64`、`linuxmusl-*`、`darwin-*`、`win32-*`)。`install` のスクリプトはなく、`node-addon-api` を使うので Node の版に縛られない。
  `engines` は `node >=22`(`npm view`、`npm pack` で確かめた)。
  `node:26-slim` は Debian(glibc)で、amd64 と arm64 の両方がある(Docker Hub、2026-12-19 更新)。
- Alternatives considered:
  - `node:sqlite`(標準): 技術選定の調査で、`better-sqlite3` を選んだ(同期 API の安定性、WAL の設定の扱いやすさ)
  - ビルドの段でコンパイル: バイナリがないときの予備。必要になるまで書かない
- Consequence: [docs/コンテナ.md](../../docs/コンテナ.md) の「ビルド済みバイナリがなければ、ここでコンパイルする」は、予備の記述のまま変えない。
  ビルドの段に、コンパイラは入れない。

## R2 基本イメージの固定

- Decision: `node:26-slim` を、実装の PR で、そのときの index の digest で固定する(`FROM node:26-slim@sha256:...`)。
- Rationale: 2026-12-26 時点の `26-slim` の index の digest は `sha256:a74d6378…`(Docker Hub)。更新で変わるので、実装の日に確かめ直す。
  digest で固定する決まりは [docs/技術スタック.md](../../docs/技術スタック.md) にある。
- Alternatives considered: タグだけで固定 → 再ビルドのたびに中身が変わる。却下。

## R3 ルートを通信なしでテストする

- Decision: Hono の `app.request(url, init)` で、ルートとミドルウェアをテストする。ポートは開かない。
- Rationale: `Host` は URL のホストから決まる。許可リストにない `Host` と `Origin` を、組み合わせて試せる(SC-003)。
  プロセスとしての起動と停止は、CI の `image` ジョブで確かめる(spec の Q4)。
- Alternatives considered: `@hono/node-server` で実際に listen するテスト → ポートの衝突と待ちが増える。起動と停止の確認は `image` ジョブで足りる。

## R4 停止の手順

- Decision: `SIGTERM` と `SIGINT` で、(1) 新しい接続を止める(`server.close()`)、(2) `PRAGMA wal_checkpoint(TRUNCATE)`、
  (3) `db.close()`、(4) 終了コード 0 で終わる。10 秒たっても閉じなければ、終了コード 1 で終わる。
- Rationale: `docker stop` の既定の待ちは 10 秒。WAL を畳んでから閉じると、ボリュームを写すだけのバックアップが安全になる。
- Alternatives considered: 信号を無視して OS に任せる → WAL のファイルが残り、バックアップの注意が増える。

## R5 Host と Origin の照合

- Decision:
  - `Host` ヘッダーからホスト名を取り(`[` で始まる IPv6 は許可しない)、小文字にして、`127.0.0.1` か `localhost` かを見る。ポート番号は見ない(spec の Q2)。
  - `Origin` があるときは、URL として読み、ホスト名が同じ2つのどちらかで、スキームが `http` のときだけ通す。読めない値(`null` を含む)は断る。
  - `Origin` がない要求は通す(ブラウザ以外のクライアントと、同じ起源の `GET`)。
  - `/healthz` は、この検査の前に置く(FR-004)。
- Rationale: DNS リバインディングは、攻撃者のホスト名が `Host` に入るので、ホスト名の照合で防げる。
- Alternatives considered:
  - 許可リストを環境変数で足せるようにする → 将来の AWS 運用のときに、認証と一緒に決める(YAGNI)

## R6 SPA の配り方

- Decision: `@hono/node-server/serve-static` で `dist/web/` を配る。`/api`、`/assets`、`/healthz` 以外で、ファイルがない経路は、`index.html` を返す(画面の枠の中で「見つかりません」を出す)。
  `/assets/*` でファイルがないときは、404 を返す(HTML を JS として読まれないため)。
  `/api` の知らない経路は、404 の JSON を返す(HTML にしない)。
- Rationale: 画面の経路(`/`、`/settings`)は、ブラウザの履歴で変わるので、サーバーは同じ HTML を返す必要がある。
- Alternatives considered: 経路ごとに HTML を作る → SPA の利点がなくなる。

## R7 画面のビルドと型

- Decision: `vite.config.ts` に `@preact/preset-vite` を入れ、出力は `dist/web/`。`tsconfig.json` に `"jsx": "react-jsx"` と
  `"jsxImportSource": "preact"` を足す。サーバーは esbuild で `dist/server.js` にまとめ、
  (`--platform=node --format=esm`、`better-sqlite3` は外部)実行の段に、本番の依存(`better-sqlite3`)だけを入れる。
- Rationale: [docs/技術スタック.md](../../docs/技術スタック.md) のビルドの分担(esbuild がサーバー、Vite が画面)のとおり。
- Risk: 既存の拡張機能のビルド(`build:extension`、`build:webview`)と型の設定が干渉しないように、
  `tsconfig.json` の `jsx` は、拡張機能の Webview が JSX を使わないので影響しない。`pnpm run typecheck` で確かめる。

## R8 SQLite を開くときの設定

- Decision: `journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`。[docs/データ構造.md](../../docs/データ構造.md#マイグレーション) のとおり。
- Rationale: DB に書くのは1つのコンテナだけ。ネットワークファイルシステムには置かない。
- Alternatives considered: `synchronous=NORMAL` → docs にない。必要になってから足す。

## R9 マイグレーションの当て方

- Decision: `src/db/migrations/` の `NNNN_name.sql` を、番号順に読む。`schema_migrations` の最大の `version` が、持っている最大の番号より大きければ、何も書かずに断る。
  未適用のものを、1つずつ `BEGIN IMMEDIATE` のトランザクションで当て、`schema_migrations` に記録する。
- Rationale: [docs/データ構造.md](../../docs/データ構造.md#マイグレーション) のとおり。SQL のファイルは、esbuild でまとめず、
  実行の段に写す(実行時に読む)。
- Consequence: Dockerfile で `src/db/migrations/` を `dist/migrations/` に写す。パスは、`main.ts` の起動の設定で渡す。

## R10 ヘルスチェック

- Decision: `HEALTHCHECK CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]`。
- Rationale: `slim` には `curl` がない。Node の `fetch` で足りるので、道具を足さない。
- Alternatives considered: `curl` を入れる → 実行の段に道具が増える(FR-016)。

## R11 `/data` の所有者

- Decision: Dockerfile で `/data` を作り、`node` ユーザーの所有にする。名前付きボリュームは、初回のマウントで、イメージの `/data` の所有者を引き継ぐ。
- Rationale: 非 root で動かし、`/data` に書けるため(FR-013)。ホストのフォルダーをバインドマウントするときは、所有者が違うと書けない。
  その場合の注意は、[quickstart.md](quickstart.md) に書く。

## R12 ログからトークンを消す

- Decision: `src/server/log.ts` が、環境変数のうち、`credentials` の `tokenEnv` と既定の3つ(`BACKLOG_API_KEY`、`GITHUB_TOKEN`、`GITLAB_TOKEN`)の値を集め、
  文字列の出力の前に `***` へ置き換える。値が空のものは数えない。
- Rationale: [docs/セキュリティ.md](../../docs/セキュリティ.md) の「ログに出さない」のとおり。この機能では外へ通信しないが、
  エラーの文に値が入る経路をなくしておく(FR-007、FR-015)。

## 未解決

なし。Hono での MCP の実装は、MCP の機能で小さな試作を作る(この機能の対象外)。
