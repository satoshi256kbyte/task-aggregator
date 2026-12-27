# Implementation Plan: 全部の案件をナビゲーションから取り直す(refetch-all-in-nav)

**Branch**: `feature/refetch-all-in-nav` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/019-refetch-all-in-nav/spec.md`

## Summary

左ナビゲーションの案件の木とは別の共通操作領域へ、全部取り直しの起点を移す。
`GET /api/state` のナビゲーション応答に、実際の `refetchWork` と同じ重複除去後の対象数をサービス別と CSV 別で追加する。
画面内の `role="dialog"` で対象を説明し、確認したときだけ既存の `/api/refetch` を呼ぶ。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Hono、Vitest、Playwright。新しい依存は足さない

**Storage**: SQLite の設定と課題の控え。保存形式は変えない

**Testing**: Vitest のサーバー・画面ユニットテスト、Playwright の Web E2E。既存の偽外部サービスを使う

**Target Platform**: Node.js 26 の単一コンテナ Web アプリ

**Project Type**: Preact + Vite の画面と Hono サーバーを持つ Web アプリ

**Performance Goals**: ナビゲーションの既存の読み取りに対象集計を含め、確認のための追加 HTTP 経路を作らない

**Constraints**: 確認前に外部サービスと `/api/refetch` を呼ばない。CSV の実パス、トークン、URL のクエリを画面やログへ出さない。
同じ取得元キーは1回だけ数え、実行時の `refetchWork` と表示を一致させる。Issue #101 の将来の折りたたみに耐える共通操作にする。

**Scale/Scope**: Backlog、GitHub、GitLab の取得元を全案件から集計する。課題の取り直し処理、設定保存、ナビゲーションの木そのものの折りたたみは対象外

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 集計はサービス種別と件数だけにし、CSV の実パス、トークン、URL のクエリを出さない。文字は Preact のテキストとして描画する |
| II 読み取り専用 | 合格 | 確認は外部 API を呼ばず、確認後も既存の取得だけを使う。外部サービスの課題を変更しない |
| III API は更新ボタンを押したときだけ叩く | 合格 | 「取り直す」を選んだときだけ `/api/refetch` を呼び、「やめる」と Escape では0件にする |
| IV ビジネスロジックのユニットテストと E2E テスト | 合格 | 集計、ダイアログ操作をユニットで、確認・取消し・既存の取り直しを E2E で検査する |
| V 品質ゲート | 合格 | 既存の品質ゲートを弱めず、ドキュメント変更は設計 PR として先に分ける |
| VI シンプルさ | 合格 | 新しい永続化や外部 API を足さず、既存のナビゲーション応答と `/api/refetch` を使う |
| 画面の変更は製品の記述を先に直す | 保留 | docs/製品の画面.md と docs/画面構成.md の変更案を設計ブランチに作り、人の承認後に実装へ進む |

設計後の再判定(2026-12-27): 原則 I〜VI は合格。画面文書の設計 PR は提案中のため、実装開始ゲートは未解決。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md(製品の記述) | ダッシュボードの案件の選び方、課題の画面 | 全部取り直すを左ナビゲーションの共通操作へ移し、対象内訳を画面内ダイアログで確認する | design/refetch-all-in-nav | pr-open前の提案 |
| docs/画面構成.md | ナビゲーション、HTTP API、課題の画面、更新と全部取り直し | 共通操作領域、対象集計、`role="dialog"`、フォーカス、取消し時の0要求を記述する | design/refetch-all-in-nav | pr-open前の提案 |
| .specify/memory/constitution.md | なし | 原則は変更しない | - | - |

## Phase 0: Research Summary

- R1: 対象集計は `buildNav` で行い、`refetchWork` と同じ `source.key` の重複除去を使う。
- R2: 操作とダイアログは App のナビゲーション共通操作に置き、課題の上の帯から全件ボタンを削除する。
- R3: `role="dialog"`、`aria-modal`、名前と説明、起点へ戻るフォーカス、Escape、Tab 循環を実装契約にする。
- R4: 取消し時は API を呼ばず、確認時だけ既存の `BoardApi.refetch` を使う。
- R5: App と BoardPage で同期状態を共有し、未選択画面・別案件・別タブでも無効状態と進行を一致させる。
- R6: サーバー集計ユニット、画面ユニット、既存 E2E の更新と確認・取消し E2E で検証する。

詳細は [research.md](research.md) を参照する。

## Phase 1: Design

### Data Model

[data-model.md](data-model.md) に、保存しない `RefetchSummary` とダイアログ状態を定義した。
設定、SQLite の控え、取り直しの実行結果の形は変更しない。

### Contracts

[contracts/refetch-dialog.md](contracts/refetch-dialog.md) に、ナビゲーション応答の `refetch`、共通操作、
ダイアログのアクセシビリティ、起動後の契約を定義した。

### Validation Guide

[quickstart.md](quickstart.md) にユニット、E2E、品質ゲートの検証手順を定義した。

## Project Structure

### Documentation (this feature)

```text
specs/019-refetch-all-in-nav/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── refetch-dialog.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── core/messages.ts                 # NavResponse と RefetchSummary の公開形
├── server/board.ts                  # 設定から対象概要を集計
├── web/App.tsx                      # 共通操作の配置と同期状態の共有
├── web/RefetchDialog.tsx            # 画面内確認、フォーカス、取消し
└── web/board/BoardPage.tsx          # 上の帯から全件ボタンを外し、共有状態を利用

test/
├── unit/server/board.test.ts        # 対象概要の重複除去と CSV 分類
├── unit/web/app.test.tsx            # ナビゲーション共通操作とダイアログ
├── unit/web/refetch-dialog.test.tsx # フォーカス、Escape、Tab、取消し
└── e2e-web/refetch-all-tasks/       # 起点、確認、取消し、既存処理
```

**Structure Decision**: ナビゲーションの共通操作は `App` の枠に置き、ダイアログは小さな画面部品へ分ける。
サーバーは既存のナビゲーション応答に表示専用の集計を追加し、取り直し実行は既存の `BoardApi.refetch` と `src/server/sync/refetch.ts` を再利用する。
設定や控えの保存と、新しい外部経路は追加しない。

## Complexity Tracking

なし。
