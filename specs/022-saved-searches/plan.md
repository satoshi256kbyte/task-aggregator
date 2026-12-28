# Implementation Plan: 検索条件を保存して案件ごとに開く(saved-searches)

**Branch**: `feature/saved-searches` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/022-saved-searches/spec.md`

## Summary

現在の検索ボックスのキーワード札を、案件ごとの名前付き保存条件として SQLite に保存する。
ナビゲーションの案件ツリーに作成順で名前を出し、選ぶと `savedSearch` URL で案件全体をキーワード検索した課題の画面を開く。
削除は即時に行い、直後の通知から同じ名前とキーワードを再保存して元に戻せる。
検索条件は Web API だけが書き、MCP の読み取り契約は変えない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Hono、better-sqlite3、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: SQLite の `saved_searches` テーブル。`0004_saved_searches.sql` で追加し、課題の控えは作り直さない

**Testing**: Vitest の core、DB、サーバー、画面ユニットテスト、fast-check の検索条件プロパティ、Playwright Web E2E、既存品質ゲート

**Target Platform**: Node.js 26 の単一コンテナ Web アプリ。ホスト公開は既存どおり `127.0.0.1` のみ

**Project Type**: Preact + Vite の画面と Hono サーバーを持つ Web アプリ

**Performance Goals**: ナビゲーションの一覧取得1回で名前と保存条件を表示する。保存・削除・元に戻すのは各操作の API 呼び出し1回とナビゲーション再取得で完了し、管理ツールへの要求は0件

**Constraints**: 保存するのは `Keyword[]` だけ。名前は trim 後1〜100文字で、同一案件の大文字小文字を区別しない重複不可。
各種類10件まで。入力値をエラー本文・ログへ出さない。MCP に書き込み経路を追加しない。
製品の記述と基本設計の変更は設計 PR の承認後に取り込む

**Scale/Scope**: 個人用アプリの案件数と保存条件数。保存条件は作成順で表示し、名前の変更、並び替え、履歴、AND/OR、表示設定や日付範囲の保存は対象外

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 保存条件にトークン、課題本文、コメント本文を入れず、エラー応答とログにも入力値を出さない |
| II 読み取り専用 | 合格 | Backlog、GitHub、GitLab へは保存・削除・復元で通信せず、既存の取得専用経路を変えない |
| III API は更新ボタンを押したときだけ叩く | 合格 | 保存条件の操作は利用者が Web 画面の操作を押したときだけ自アプリ API を呼び、管理ツールへは呼ばない |
| IV ビジネスロジックのユニットテストと E2E テスト | 合格 | キーワード保存・検査をユニットとプロパティで、画面の3シナリオを E2E で確かめる |
| V 品質ゲート | 合格 | 既存の型検査、lint、format、coverage、build、E2E、markdownlint、read-only 検査を弱めない |
| VI シンプルさ、設定を変えるのは Web 画面だけ | 合格 | SQLite に1表を足し、Web API だけが書く。MCP は既存の読み取り専用契約のままにする |
| 画面の変更は製品の記述を先に直す | 承認待ち | `design/saved-searches` の設計 PR で製品の記述と基本設計を変更し、人の承認・マージ後に実装する |

## Design Feedback

*GATE: すべての行に設計 PR ができ、マージされるまで機能 PR をマージしない。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md(製品の記述) | ダッシュボードの案件の選び方、課題の画面 | 案件ごとの保存条件の表示、保存、開く、削除、元に戻す | FEATURE_PR の依存先 `design/saved-searches` | 承認待ち |
| docs/機能-課題の絞り込み.md(製品の記述) | シナリオ、ページ再表示 | `saved-searches/*` の3シナリオと、保存条件 URL の復元 | FEATURE_PR の依存先 `design/saved-searches` | 承認待ち |
| docs/製品のデータ.md(製品の記述) | 保存した検索条件、Web 画面だけの変更 | 案件に属する保存条件の意味と MCP 非変更 | FEATURE_PR の依存先 `design/saved-searches` | 承認待ち |
| docs/画面構成.md | ナビゲーション、URL、HTTP API | `savedSearch`、ナビゲーション応答、作成・削除 API、元に戻す通知 | FEATURE_PR の依存先 `design/saved-searches` | 承認待ち |
| docs/データ構造.md | 設定(SQLite)、マイグレーション | `saved_searches` 表と `0004_saved_searches.sql` | FEATURE_PR の依存先 `design/saved-searches` | 承認待ち |
| .specify/memory/constitution.md | なし | 原則は変更しない | なし | - |

## Project Structure

### Documentation (this feature)

```text
specs/022-saved-searches/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── saved-searches.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── search.ts                 # 既存の Keyword と一致判定を再利用
│   ├── saved-search.ts           # 保存条件の入力検査と正規化
│   └── messages.ts               # NavResponse、保存条件、API の共有型
├── db/
│   ├── migrations/0004_saved_searches.sql
│   ├── saved-searches-read.ts    # ナビゲーション向けの検査済み読み取り
│   └── saved-searches-write.ts   # Web API だけが import する保存・削除
├── server/
│   ├── board.ts                  # ナビゲーションへ保存条件を含める
│   ├── app.ts                    # Web API の経路を登録
│   └── routes/saved-searches.ts  # 作成・削除の HTTP 経路
└── web/
    ├── App.tsx                   # 保存・削除・復元後のナビゲーション再取得
    ├── NavTree.tsx               # 保存した検索の行と削除ボタン
    ├── styles.css                # 保存条件の行と通知の配置
    └── board/
        ├── api.ts                # savedSearch のページ URL と保存 API
        ├── BoardPage.tsx         # URL から保存条件のキーワードを初期化
        └── SearchBox.tsx         # 現在のキーワードを保存する操作

test/
├── unit/core/saved-search.test.ts
├── property/saved-search.property.test.ts
├── unit/db/saved-searches.test.ts
├── unit/server/saved-searches-route.test.ts
├── unit/web/nav-tree.test.tsx
├── unit/web/board/search-box.test.tsx
├── unit/web/board/board-page.test.tsx
└── e2e-web/view-project-tasks/
    ├── save-current-keywords.spec.ts
    ├── open-saved-search.spec.ts
    └── delete-and-undo-saved-search.spec.ts
```

**Structure Decision**: 既存の `src/core/search.ts`、`NavTree`、`BoardPage`、Hono の route 分割を使う。
保存条件の DB 読み取りと書き込みを分け、MCP から書き込みモジュールを import できない境界を維持する。
既存の設定 JSON と `settings_meta.revision` には保存条件を混ぜない。

## Phase 0: Research Summary

[research.md](research.md) にまとめた。

- R1: 保存するのは `Keyword[]` だけで、空の条件も保存できる。
- R2: SQLite の案件別テーブルを使い、Web API だけが書く。
- R3: `project` と `savedSearch=<id>` の URL で案件全体を開く。
- R4: 既存のナビゲーション応答に保存条件を含め、作成順で表示する。
- R5: 削除は即時、通知から通常の作成 API を使って元に戻す。
- R6: 名前とキーワードをサーバーで検査し、入力値をエラー応答・ログへ出さない。
- R7: `0004_saved_searches.sql` を足し、控えを作り直さない。

## Phase 1: Design

### Data and validation

1. `saved_searches` は案件の DB 行を参照し、`name` と `keywords` を保存する。案件削除時は連動削除する。
2. `saved_search.ts` は入力の trim、名前の長さ、名前の大文字小文字を区別しない重複、キーワードの種類・空文字・重複・種類ごとの10件上限を検査する。
3. 保存時に候補の存在を管理ツールへ問い合わせない。保存条件を開いたときも、課題の控えだけを使う。
4. 保存条件の読み取りは不正な DB 行を画面へ値付きで出さずに除外する。

### Web API

1. 範囲のない `GET /api/state` の `NavResponse` に `savedSearches` を足す。MCP の応答型と reader は変更しない。
2. `POST /api/saved-searches` は検査後に新しい `position` で追加し、`201` と保存済み条件を返す。
3. `DELETE /api/saved-searches/<id>?project=<project-name>` は案件を識別して即時削除し、復元に必要な値を返す。別案件の存在は明らかにしない。
4. 422、404、500 は既存のエラー方針に合わせ、入力値を含めない。

### Web screen

1. `NavTree` はサービスと取得元の後に保存条件の行を出し、名前は `savedSearch` 付きリンクにする。削除は名前リンクと別のキーボード操作可能なボタンにする。
2. `SearchBox` は現在の札を名前付きで保存する操作を提供する。保存後は `App` がナビゲーションを取り直す。
3. 保存条件 URL はナビゲーション応答から条件を解決し、案件全体を開いて `BoardPage` の初期キーワードにする。保存条件がなければ alert を出し、未絞り込み表示へフォールバックしない。
4. 削除成功時の応答を `role="status"` の元に戻す通知へ渡す。復元失敗時は通知し、ナビゲーションを読み直す。
5. 保存条件を開いた後の札変更はローカル状態だけを変え、保存条件を更新しない。ガント、一覧、バーンダウンの既存の検索適用を再利用する。

### Constitution re-check

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I〜VI | 合格 | トークンと本文を保存せず、管理ツールを変更せず、Web API だけで SQLite を変更し、既存の品質ゲートと MCP 読み取り専用境界を維持する |
| 製品の記述を先に直す | 承認待ち | 設計 PR `design/saved-searches` の5文書を人が承認・マージしてから機能 PR を進める |

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| なし | constitution の原則に反する複雑さは追加しない | - |
