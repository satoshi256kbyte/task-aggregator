# Implementation Plan: コンテナで動く Web アプリの土台(container-web-foundation)

**Branch**: `feature/container-web-foundation` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/011-container-web-foundation/spec.md`

## Summary

VS Code 拡張の隣に、単独のコンテナで動く Web アプリの土台を足す。Hono のサーバー1プロセスが、画面の枠(Preact の SPA)、
`/healthz`、設定の `GET` と `PUT /api/settings` を出す。設定は SQLite(`better-sqlite3`)に入れ、起動のたびに未適用のマイグレーションを当てる。
`Host/Origin ガード → 認証スロット(allowAll) → ルート` の順でミドルウェアを置く。拡張機能のコードは、この機能では消さない。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- サーバーは `src/server/` に置く。アプリ本体(`app.ts`)は、起動と停止(`main.ts`)から分け、`app.request()` で通信なしにテストできるようにする(FR-001、FR-010、FR-011)
- DB は `src/db/` に閉じ込める。読む関数と書く関数を別の export にする。マイグレーションは `src/db/migrations/NNNN_*.sql` の連番(FR-006、FR-008、FR-009)
- 設定の保存の検査は、設定の画面の既存の検査(`src/config/settings-draft.ts`)をそのまま使う。HTTP API の形とのつなぎは `src/config/settings-api.ts`(設計 PR #76)
- 環境変数は `src/config/env.ts` だけが `process.env` を読む。`PORT`、`BIND_HOST`、`TASK_DB_PATH` の検査を足す(FR-012、FR-015)
- 画面の枠は `src/web/`。ナビゲーションと、案件がない一覧の文だけを出す(FR-003)
- イメージは、ビルドの段と実行の段に分ける。非 root、`HEALTHCHECK`、`/data` の所有者を設定する(FR-013、FR-016)
- 調べたこと: [research.md](research.md)、テーブルと型: [data-model.md](data-model.md)、
  HTTP の形: [contracts/http.md](contracts/http.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時に Hono 5.0.6、`@hono/node-server` 2.2.0、`better-sqlite3` 13.2.0、画面に Preact 11.3.0。
ビルドに Vite 8.4.6、`@preact/preset-vite` 2.10.6。版は実装の PR で `package.json` に固定する。MCP の SDK と Zod は、この機能では入れない

**Storage**: SQLite の `/data/app.db`(WAL)。この機能のテーブルは、設定の6つと `schema_migrations`。課題の控えのテーブルは、課題の画面の機能で足す

**Testing**: Vitest(ユニット、`app.request()` による通信なしのルートのテスト、一時フォルダーの実 SQLite を使う DB のテスト)、
fast-check(マイグレーション、設定の保存、Host と Origin)、jsdom(Preact の部品)、
Playwright(`@playwright/test` 1.66.1。ビルドしたサーバーを実プロセスで起動し、画面の枠を確かめる。名前は `foundation/<内容>`)。
イメージの確かめは CI の `image` ジョブ(hadolint、ビルド、起動、`/healthz`、ボリュームを付け直した2回目の起動、`docker stop`)

**Target Platform**: Linux のコンテナ(`node:26-slim`、amd64 と arm64)。手元は macOS の Colima

**Project Type**: Web サービス(1プロセスのサーバーと SPA。既存の拡張機能と同じリポジトリ)

**Performance Goals**: 起動して `/healthz` が成功するまで 5 秒以内を目安にする(SQLite を開く、マイグレーションを当てる、listen する)。自動では確かめない

**Constraints**: 起動と画面の表示で外部サービスへ通信しない(FR-005)。トークンの値を DB、応答、ログに出さない(FR-007)。
製品のコードにテスト用の分岐を入れない。`src/` の既存の拡張機能のコードと、その E2E は壊さない

**Scale/Scope**: 要件 FR-001〜FR-016、ユーザーストーリー5つ。製品の機能の文書のシナリオはなし(spec の Q4)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | DB にトークンの列を作らず、ログは出す前にトークンの値を `***` にする(FR-007)。画面の文字は Preact が文字として入れ、`dangerouslySetInnerHTML` は使わない |
| II 読み取り専用 | 合格 | 外部サービスへ通信する処理を、この機能では足さない |
| III 更新を押したときだけ | 合格 | 起動と画面の表示で、通信しない(FR-005、SC-005)。統合テストで、外への通信が0件であることを確かめる |
| IV テスト | 合格 | ユニット、プロパティ、実 SQLite の DB のテスト、ルートのテストを書く。画面の枠は Playwright の E2E で確かめる(spec の Q4)。製品のシナリオがないので、名前は `foundation/<内容>` とし、この例外を設計 PR で `docs/品質.md` に書く。テスト用の分岐は入れない。スクリプトや文書の中身を読むテストは作らない |
| V 品質ゲート | 合格 | 既存の検査をそのまま通す。`image` ジョブ(hadolint)を足す。`docs/品質.md` にすでにある。GitHub Actions を書くので actionlint を通す。constitution の一覧に `image` を入れるかは、利用者の判断が残っている(別の設計 PR) |
| VI シンプルさ | 合格 | 1コンテナ、1プロセス。DB は設定だけ(課題の控えは次の機能)。認証は置かず、`127.0.0.1` だけに公開し、認証を足す場所を分けた |
| 技術スタックの制約 | 合格 | 技術スタック表の Hono、Preact、`better-sqlite3`、Vite、Docker のとおり。表にない依存は足さない |

設計後の再判定(2026-12-26): 合格。[data-model.md](data-model.md) の DB にトークンの列はなく、
[contracts/http.md](contracts/http.md) は `/healthz`、`/api/settings`、静的ファイルだけ。外部サービスへの経路は1つもない。
違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

[spec.md](spec.md#設計書への反映) の1行目(Host のポート番号)と、この計画で新しく出た2行目は、同じ設計 PR #75 が引き受ける。
3行目(E2E の名前)は、別の話なので、別の設計 PR が引き受ける。
同じ内容を2か所に書かないため、詳細は設計 PR #75 の本文に置く。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/セキュリティ.md | ネットワークの守り(Host の許可リスト) | ポート番号を問わず、ホスト名だけを照合する。公開のポートが中の `PORT` と違っても使えるようにするため | #75 | merged |
| docs/セキュリティ.md | ネットワークの守り(断り方) | Host と Origin の検査で断るときは 403、`POST` と `PUT` の `Content-Type` が違うときは 415 を返す。形は `{ "error": "forbidden" }` と `{ "error": "unsupported-media-type" }` で、要求の値を入れない。docs に決まりがなく、E2E と実装の食い違いを防ぐため | #75 | merged |
| docs/品質.md | E2E とシナリオの対応 | 製品のシナリオを持たない土台の E2E は、名前を `foundation/<内容>` とする。決まりに例外がないと、実装が決まりに合わなくなるため | #77 | merged |
| docs/(製品の記述) | None | None | - | - |
| docs/画面構成.md | HTTP API(設定の経路の応答) | 422 の `path` と `code` を既存の検査の形に、8 MiB を超える本文は空の 413 に。計画の後にマージされた設計 PR で、実装を合わせた | #76 | merged |
| docs/セキュリティ.md | ネットワークの守り(断り方) | 403 と 415 の本文を空にする。#75 と #76 の食い違いを直す | (作成後に記入) | proposed |
| docs/ほか | プロダクト名 | イメージの名前を `task-aggregator` に。計画の後にマージされた設計 PR で、実装を合わせた | #78 | merged |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/011-container-web-foundation/
├── plan.md              # この文書
├── research.md          # Phase 0: 調べたこと
├── data-model.md        # Phase 1: テーブルと型
├── quickstart.md        # Phase 1: 確かめ方
├── contracts/
│   └── http.md          # Phase 1: HTTP の形
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
Dockerfile                         # 新規。ビルドの段と実行の段
.dockerignore                      # 新規
vite.config.ts                     # 新規。画面のビルド
playwright.config.ts               # 新規。ビルドしたサーバーを起動して、画面の枠を確かめる
vitest.config.ts                   # カバレッジの対象に src/db、src/server を足す
src/
├── server/                        # 新規
│   ├── index.ts                   # 起動の入口(実際の listen と信号だけ。カバレッジの対象外)
│   ├── main.ts                    # 起動の流れ(環境変数、DB、マイグレーション、listen)
│   ├── shutdown.ts                # 停止の手順
│   ├── app.ts                     # Hono アプリ。ミドルウェアの順とルートを組む
│   ├── guard.ts                   # Host/Origin ガード、Content-Type の検査
│   ├── auth.ts                    # 認証スロット(allowAll)
│   ├── log.ts                     # トークンの値を ***  にして出す
│   └── routes/
│       ├── health.ts              # GET /healthz
│       ├── settings.ts            # GET と PUT /api/settings
│       └── static.ts              # 画面の静的ファイルと、SPA の戻り先
├── db/                            # 新規
│   ├── open.ts                    # DB を開き、PRAGMA を設定する
│   ├── migrate.ts                 # 連番の SQL を当てる。新しい版なら断る
│   ├── migrations/0001_init.sql   # 設定の6テーブルと settings_meta
│   ├── settings-read.ts           # 設定を読む関数だけ
│   └── settings-write.ts          # 設定を書く関数だけ(revision を比べる)
├── config/
│   ├── env.ts                     # 既存。PORT、BIND_HOST、TASK_DB_PATH の読み取りを足す
│   └── settings-api.ts            # 新規。API の形と、既存の検査(settings-draft.ts)をつなぐ
├── core/
│   └── messages.ts                # 既存。HTTP API の型(設定、エラーの形)を足す
├── web/                           # 新規
│   ├── index.html
│   ├── main.tsx
│   ├── App.tsx                    # 左のナビゲーションと、右の領域
│   └── NotFound.tsx
└── extension/、webview/、storage/ # 既存。この機能では変えない

test/
├── unit/
│   ├── server/                    # app.request() によるルートと、ガードのテスト
│   ├── db/                        # 一時フォルダーの SQLite を使うテスト
│   ├── config/                    # 設定の検査と環境変数のテスト
│   └── web/                       # jsdom による Preact の部品のテスト
├── property/                      # Host と Origin、設定の保存、マイグレーションの性質
└── e2e-web/foundation/            # Playwright の E2E(画面の枠)

.github/workflows/ci.yml           # image ジョブを足す
package.json                       # 依存、build:server、build:web、start を足す
```

**Structure Decision**: 既存の拡張機能のコード(`src/extension/`、`src/webview/`、`src/storage/`)はそのまま残し、
新しい層を `src/server/`、`src/db/`、`src/web/` に足す。`src/core/`、`src/config/` は、両方から使う。
`src/storage/` は、課題の画面の機能で `src/db/` に統合する。この機能では触らない。

## Complexity Tracking

なし。
