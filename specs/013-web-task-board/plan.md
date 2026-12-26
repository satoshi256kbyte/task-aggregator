# Implementation Plan: Web の課題の画面(表示、更新、全部取り直し)(web-task-board)

**Branch**: `feature/web-task-board` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/013-web-task-board/spec.md`

## Summary

拡張機能の課題の画面のうち、一覧での表示、更新、全部取り直し、元の課題を開くを、Web アプリに移す。
あわせて、裏で進める更新(#90)、日付の範囲(#88、一覧の分)、リンクのコピー(#89)、担当者をすべて持つこと(#87)を入れる。
課題の控えは SQLite に入れる。作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 更新と全部取り直しの進行(`src/extension/refresh.ts`、`refetch.ts`)は、VS Code に依存しない。`src/server/sync/` に移し、
  拡張機能はそこから import する(拡張機能は 015 で消す)。送る前の確かめ(`confirmBeforeSend` など)は、Web では使わない(製品の記述から外れた)
- 控えの読み書きは `src/db/cache-read.ts` と `cache-write.ts`。進行の論理が使う `CacheFile` の形と、SQLite の行の間を変える。
  保存は取得元ごとに1つのトランザクション。`seenIds` は `tasks.seen_in_refetch` の印にする([docs/データ構造.md](../../docs/データ構造.md#控えsqlite))
- 状態は、既存の `src/core/view-state.ts` の `buildState` で作り、`GET /api/state` で返す。元の課題を開く URL は、既存の `resolveOpenableUrl` の条件で、サーバーが付ける
- 設定は 012 の `src/db/settings-read.ts` から読み、既存の `parseSettings` で取得元(`ResolvedSource`)にする
- 呼び先の上書きの環境変数(`docs/外部API.md`)を、`src/adapters/` に足す。E2E は、これで偽のサーバーへ向ける
- 更新と全部取り直しは、`src/server/refresh-job.ts` が裏で進める。`POST` は始めたら 202 を返し、`GET /api/refresh` が更新の様子を返す。
  更新の様子(`running`、`done`、`total`、`generation`、`finishedAt`、`failed`)はプロセスの中に持つ(research R6)
- 担当者は、共通のタスクの `assignees`(配列)にし、`task_assignees` に縦持ちで書く。アダプターは、すべての担当者を返す(research R7)
- 日付の範囲の当てはまりと、リンクの文字の組み立ては、`src/core/date-range.ts` と `src/core/task-links.ts` の純粋な関数(research R8、R9)
- 画面は `src/web/board/`。ナビゲーションの案件の一覧、上の帯(更新、全部取り直す、最終更新、日付の範囲、処理中の印、描き直すかの確認)、
  一覧の表(選択欄、リンクのコピー)
- 調べたこと: [research.md](research.md)、テーブルと型: [data-model.md](data-model.md)、
  HTTP の形: [contracts/http.md](contracts/http.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし。011 と 012 が入れたもの(Hono、`better-sqlite3`、Preact)を使う

**Storage**: SQLite に控えのテーブル(`source_cache`、`tasks`、`task_tags`、`task_assignees`、`task_milestones`、`task_refs`、`refetch_progress`)を足す
(マイグレーション `0002`)。`task_tags` と `task_milestones` は作るが、値は検索の機能で入れる

**Testing**: Vitest(控えの読み書き、状態、経路)、fast-check(控えの保存と読み戻し、取得元ごとの失敗)、MSW(呼び先の上書き)、jsdom(画面)、
Playwright(28シナリオ。Backlog は CSV、GitHub と GitLab は `test/fake-api/server.ts`)。StrykerJS は `src/core/` と `src/adapters/` が対象で、呼び先の上書きが入る

**Target Platform**: 011 のコンテナ

**Project Type**: Web アプリ(1コンテナ、1プロセス)

**Performance Goals**: 時間の目標は置かない(012 と同じ。個人用)

**Constraints**: 画面を開くことと範囲の切り替えで、外へ通信しない。外への要求は取得だけ。トークンの値を控え、応答、ログに出さない。
製品のコードにテスト用の分岐を入れない。拡張機能のビルドとテストは壊さない

**Scale/Scope**: 要件 FR-001〜FR-018、28シナリオ。見せ方の切り替え、検索ボックス、名寄せの一覧は入れない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | トークンは `src/config/env.ts` から受け、控えのテーブルにトークンの列はない。失敗の文は種類と HTTP の状態の番号だけ。ログは 011 の消す仕組みを通す |
| II 読み取り専用 | 合格 | 取得の論理は既存のまま。読み取り専用の検査を `src/server/sync/` にも当てる |
| III 更新を押したときだけ | 合格 | `GET /api/state` と `GET /api/refresh` は外へ通信しない。更新と全部取り直しは `POST` を押したときだけ始まり、裏で進んでも、定期の取得はしない。上限、失敗した取得元を残す決まりは既存のまま |
| IV テスト | 合格 | 28シナリオに E2E を1つずつ。控えの統合は既存のユニットとプロパティ、SQLite の読み書きは新しいユニットとプロパティ |
| V 品質ゲート | 合格 | 既存の検査をそのまま通す |
| VI シンプルさ | 合格 | 控えは属性とつながりの参照だけで、本文とコメントの文は入れない(v2.1.0)。集計はメモリ上 |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-26): 合格。[data-model.md](data-model.md) のテーブルは docs のとおりで、トークンの列はない。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/画面構成.md | 課題の画面(上の帯) | 上の帯に全部取り直すのボタンを足す(spec の Q2) | #82 | pr-open |
| docs/画面構成.md | HTTP API(`state` の中身) | ナビゲーションの案件の一覧(案件、サービス、取得元の名前、前回の失敗の印、取得元のない案件の名前)の出どころが書かれていない。`GET /api/state` を範囲なしで呼ぶと、案件の一覧だけを返す、と書く | #83 | pr-open |
| docs/外部API.md | 呼び先の上書き | GitLab の GraphQL(PR と MR の状態)の呼び先の上書きがない。`GITLAB_API_BASE_URL` の末尾の `/api/v4` を `/api/graphql` に替えたものを使う、と書く | #84 | pr-open |
| 製品の記述、docs/データ構造.md、docs/外部API.md、docs/画面構成.md | 担当者とマイルストーン、検索の候補 | 担当者とマイルストーンをすべて持ち、縦持ちの表に入れる。題名の語の検索を外す | #87 | pr-open |
| 製品の記述(docs/機能-課題の絞り込み.md、docs/製品の画面.md)、docs/画面構成.md | 日付の範囲 | 日付の範囲で絞り、前へ、次へ、今日で動かす | #88 | pr-open |
| 製品の記述(docs/機能-課題のリンクのコピー.md、docs/製品の画面.md)、docs/画面構成.md | リンクのコピー | `[題名](URL)` の形で、1件と選んだ複数をコピーする | #89 | pr-open |
| 製品の記述(docs/機能-案件の課題の更新.md、docs/機能-課題の全部の取り直し.md)、docs/画面構成.md、docs/全体構成.md | 更新を裏で進める | 202、`GET /api/refresh`、描き直すかの確認 | #90 | pr-open |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/013-web-task-board/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── http.md
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
src/
├── adapters/              # 呼び先の上書きを足す(BACKLOG_API_BASE_URL など)
├── config/env.ts          # 呼び先の上書きの環境変数を読む
├── db/
│   ├── migrations/0002_cache.sql   # 控えのテーブル
│   ├── cache-read.ts      # 控えを読む(MCP も使える)
│   └── cache-write.ts     # 取得元ごとに1トランザクションで書く
├── server/
│   ├── sync/              # 拡張機能から移す。refresh.ts、refetch.ts(VS Code に依存しない)
│   ├── board.ts           # 設定と控えから状態を作る
│   ├── refresh-job.ts     # 更新と全部取り直しを裏で進め、更新の様子を持つ
│   ├── sync-runner.ts     # 更新と全部取り直しの1回分を組み、取得元ごとに保存する
│   └── routes/board.ts    # GET /api/state、GET /api/refresh、POST /api/refresh、POST /api/refetch
├── core/
│   ├── date-range.ts      # 日付の範囲の既定、ずらし、当てはまり
│   ├── task-links.ts      # [題名](URL) の組み立て
│   ├── open-url.ts        # 元の課題を開いてよい URL の検査(拡張機能から移す)
│   └── refetch-position.ts # 全部取り直しの続きの位置の形
├── extension/             # sync を import するように直すだけ
└── web/
    ├── App.tsx            # ナビゲーションを、案件、サービス、取得元の木にする
    └── board/
        ├── BoardPage.tsx  # 上の帯と一覧
        ├── TaskList.tsx   # 選択欄とリンクのコピー
        ├── DateRange.tsx
        ├── RefreshStatus.tsx  # 処理中の印と、描き直すかの確認
        ├── Problems.tsx   # 取得元ごとの失敗と、取りきれていないことの行
        └── api.ts

test/
├── unit/db/、unit/server/、unit/web/board/、property/
└── e2e-web/{view-project-tasks,refresh-project-tasks,refetch-all-tasks,open-original-task,filter-tasks,copy-task-links}/
```

**Structure Decision**: 更新と全部取り直しの進行は `src/server/sync/` に置く([docs/全体構成.md](../../docs/全体構成.md#モジュール) の `src/server/` の役目)。
拡張機能がそれを import するのは、015 で拡張機能を消すまでの間だけ。

## Complexity Tracking

なし。
