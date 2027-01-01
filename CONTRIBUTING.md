# 開発者向けガイド

開発の決まりは、[constitution](.specify/memory/constitution.md) にあります。先にそちらを読んでください。
使う人向けの説明は、[README](README.md) にあります。

## 開発の準備

| 道具 | 版 | 入れ方 |
| --- | --- | --- |
| Node.js | 26 | mise で入れ、`.tool-versions` で固定する |
| pnpm | `package.json` の `packageManager` | Corepack で起動する |

```bash
corepack pnpm install
```

## よく使うコマンド

| やりたいこと | コマンド |
| --- | --- |
| フォーマットを直す | `corepack pnpm run format` |
| リント | `corepack pnpm run lint` |
| 型検査 | `corepack pnpm run typecheck` |
| ユニットとプロパティベースのテスト | `corepack pnpm run test` |
| カバレッジつきのテスト | `corepack pnpm run test:coverage` |
| ミューテーションテスト | `corepack pnpm run test:mutation` |
| ビルド(サーバーと画面) | `corepack pnpm run build` |
| E2E テスト(Playwright。ビルドしてから) | `corepack pnpm run test:e2e` |
| 画面のスクリーンショット | `corepack pnpm run screenshots` |

E2E は、ビルドしたサーバーを起動し、ブラウザと MCP のクライアントから、機能のシナリオを確かめます。
GitHub と GitLab は 127.0.0.1 の偽のサーバーに向け、Backlog は作り物の CSV で読みます([docs/品質.md](docs/品質.md))。
E2E は、アプリを 18080、偽の GitHub を 18181、偽の GitLab を 18182 で待ち受けます。
同じマシンで別の作業ツリーの E2E を同時に動かすときは、`TMT_E2E_PORT_BASE` で起点をずらします。
偽の GitHub と GitLab は、起点に 101 と 102 を足した番号を使います。

```bash
TMT_E2E_PORT_BASE=28080 corepack pnpm run test:e2e
```

初めて動かすときは、Playwright のブラウザを入れます。

```bash
corepack pnpm exec playwright install chromium
```

配るのは Docker のイメージだけです。公開のレジストリには置きません。
置くのは、非公開の GitHub Container Registry(`ghcr.io`)だけです。作り方と起動のしかたは [docs/コンテナ.md](docs/コンテナ.md) にあります。

## 動かして試す

1. `corepack pnpm run build` でサーバーと画面をビルドします。
2. サーバーを起動し、ブラウザで `http://127.0.0.1:8080/` を開きます。DB の既定の場所(`/data/app.db`)はコンテナの中の場所なので、
   手元ではリポジトリの中の `.data/`(リポジトリに入れない)を、絶対パスで渡します。
   環境変数は [docs/データ構造.md](docs/データ構造.md#環境変数) にあります。

   ```bash
   mkdir -p .data
   TASK_DB_PATH="$PWD/.data/app.db" BIND_HOST=127.0.0.1 corepack pnpm run start
   ```

3. コンテナで試すときは、[docs/コンテナ.md](docs/コンテナ.md) の手順でイメージを作って起動します。

## 進め方

1. 機能ごとに、Spec Kit の順番で進めます。
   `/speckit.specify`、`/speckit.clarify`、`/speckit.plan`、`/speckit.checklist`、
   `/speckit.tasks`、`/speckit.analyze`、`/speckit.implement`。
2. 作業ブランチを切り、main への PR で取り込みます。main へ直接 push しません。
3. 製品の振る舞いを変えるときは、先に `docs/` の製品の記述を変えます。
   Spec Kit の途中で基本設計書を変えるべき内容が出たら、[AGENTS.md](AGENTS.md) の決まりで、機能と別の設計の PR で直します。
4. テストを先に書き、失敗(赤)を確かめてから実装します。
5. 実装が終わったら、`/speckit.analyze` で仕様と計画を突き合わせます。
6. PR を出す前に、品質ゲートを通します。合否は終了コードで見ます。

## AI エージェントが動かす検査

機械的な検査(整形、lint、型検査、`check:read-only`、ユニットテスト、`build`、markdownlint)は、
速いので、AI エージェントは、回数を気にせず、いつでも動かします。
絞るのは、時間と消費が大きい次の2つだけです。

| 検査 | エージェントが動かす範囲 | 全体を動かす所 |
| --- | --- | --- |
| E2E | 変えた機能のシナリオだけ(`playwright test <spec のパス>`) | CI の `e2e` ジョブ |
| スクリーンショット | 撮らない。PR の本文にも貼らない | なし |

- 全部の E2E は、エージェントが動かしません。CI に任せます。
- 理由は、全部の E2E とスクリーンショットの撮影を、直すたびに繰り返すと、AI の消費が大きくなるためです。
  CI が全部を動かすので、守りは減りません。
- コミットの前には、軽い検査だけが自動で動きます(`.husky/pre-commit`)。
  lint-staged が、ステージしたファイルの整形(prettier)、ESLint、型検査、Markdown を検査します(設定は `lint-staged.config.mjs`)。
  `pnpm install` が husky で Git のフックを設定します。数分かかる検査は入れていません。
- `pnpm run screenshots` は残してあります。人が見た目を確かめたいときに使います。

## 文書

| 文書 | 中身 |
| --- | --- |
| [docs/プロダクト概要.md](docs/プロダクト概要.md) | 製品が何か |
| `docs/機能-*.md` | 機能ごとの、何をするか(シナリオ) |
| [docs/](docs/README.md) | 基本設計書。どう作るか |
| `specs/` | 機能ごとの仕様、計画、タスク。Spec Kit が作る |

品質ゲートの一覧と、文書と実装の整合性の確かめ方は、[docs/品質.md](docs/品質.md) にあります。

## 守ること

- トークンを、コード、ログ、エラーメッセージ、保存した控えに書かない。
- 外部サービスへは、取得だけをする。
- API は、更新ボタンを押したときだけ呼び出す。
