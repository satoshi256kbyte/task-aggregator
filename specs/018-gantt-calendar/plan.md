# Implementation Plan: ガントチャートの日付見出しと休みの日(gantt-calendar)

**Branch**: `feature/gantt-calendar` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: [GitHub Issue #103](https://github.com/satoshi256kbyte/task-multi-tracker/issues/103) と Issue #109 のコメント。

## Summary

ガントの既存の日付範囲を、日ごとの列として上部の2段の見出しへ反映する。
年月のまとまりと日の列を同じ範囲から作り、土日と同梱した日本の祝日に分類を付ける。
見出しと本体の同じ列へ休みの日の背景を付け、見出しの `title` と読み上げの名前にも曜日・祝日名を入れる。
今日の日は見出しの印と既存の縦線で示す。

祝日のデータは `@holiday-jp/holiday_jp@2.5.2` を依存に追加して同梱する。
祝日判定と日付列の分類は `src/core/gantt-calendar.ts` の純粋な関数とし、ユニットテストと fast-check のプロパティテストで確かめる。
Issue #109 に合わせ、現行イナズマ線と「遅れ n 日」の営業日計算は変更しない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Vite、Vitest、fast-check、`@holiday-jp/holiday_jp@2.5.2`

**Storage**: なし。祝日のデータは依存に同梱され、SQLite は変更しない

**Testing**: Vitest、`@fast-check/vitest`、Playwright。core の純粋な日付分類にはユニットとプロパティテストを置く。
画面には月またぎ、土日祝、今日、未収録年、外部通信なしの E2E を置く。

**Target Platform**: Node.js 26 の単独コンテナとブラウザー

**Project Type**: 1コンテナの Web アプリ

**Performance Goals**: 既存のガント描画と同程度。通常の範囲の日数に対して、日付列の計算が線形に完了する。

**Constraints**: 祝日の実行時通信は禁止。祝日表にない年は土日だけ。日付列は範囲内の全日を持つ。
画面の文字は安全に属性へ渡す。イナズマ線の既存計算は変更しない。

**Scale/Scope**: 既存のガントの日付範囲。現在の課題表示、一覧、バーンダウン、MCP の契約は変更しない。

## Constitution Check

*GATE: Phase 0 research 前と Phase 1 design 後に確認する。*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 祝日名と日付だけを扱い、トークンを画面や属性へ渡さない |
| II 読み取り専用 | 合格 | 祝日データは依存に同梱し、外部 API を呼ばない |
| III 更新を押したときだけ | 合格 | ガントの日付列は保存済みの状態から計算し、画面を開いたときに外部通信しない |
| IV テスト | 合格 | `src/core/` の純粋関数をユニット・プロパティで、画面シナリオを E2E で確かめる |
| V 品質ゲート | 合格 | 既存の品質ゲートを弱めず、依存の SCA と Markdown lint も通す |
| VI シンプルさ | 合格 | 新しいサービス、DB、API、設定を追加せず、既存ガントへ列と分類を足す |
| 技術スタック | 合格 | TypeScript、Preact、Vitest、fast-check を使い、Node.js 26 に合わせる |

設計後の再判定: 合格。設計 PR の承認・マージ前は実装へ進まない。

## Design Feedback

*GATE: `/speckit.tasks` の前に各行へ設計 PR の成果物があり、機能 PR のマージ前に設計 PR がマージされていること。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/機能-見せ方の切り替え.md | ガントの説明、シナリオ | 年月・日の見出し、土日・祝日の区別、今日の印を製品の振る舞いとして追加 | `design/gantt-calendar` のローカルコミット `fd6c6f6` | draft。人の承認待ち |
| docs/画面構成.md | 課題の画面、ガント | 2段の日付列、休みの日の属性、同梱祝日表と未収録年の扱いを基本設計へ追加 | `design/gantt-calendar` のローカルコミット `fd6c6f6` | draft。人の承認待ち |
| docs/技術スタック.md | 実行と開発、依存 | `@holiday-jp/holiday_jp@2.5.2` の採用理由、収録範囲、MIT License、対象外年の扱いを記録 | `design/gantt-calendar` のローカルコミット `fd6c6f6` | draft。人の承認待ち |
| docs/画面構成.md | イナズマ線 | 営業日計算へ変更する案 | - | Issue #109 の将来ゲージへ延期。変更しない |
| constitution | 原則 | 変更なし | - | - |

設計 PR が承認されるまで、製品の記述と基本設計書の変更を feature ブランチへ入れない。

## Project Structure

### Documentation (this feature)

```text
specs/018-gantt-calendar/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── core/
│   └── gantt-calendar.ts       # 日付列、年月まとまり、曜日・祝日・今日の分類
└── web/
    ├── board/
    │   └── GanttView.tsx       # 日付見出しと列の描画
    └── styles.css              # 明るい・暗いテーマの休日列と今日の印

test/
├── unit/core/
│   └── gantt-calendar.test.ts
├── property/
│   └── gantt-calendar.property.test.ts
├── unit/web/board/
│   └── gantt-view.test.tsx
└── e2e-web/switch-task-view/
    └── read-gantt-calendar.spec.ts

package.json                 # 祝日パッケージの依存
pnpm-lock.yaml               # 固定した依存の解決結果
```

`src/webview/` は廃止済みの拡張機能経路であり、この機能では変更しない。
既存のガントの範囲計算を再利用し、API、DB、課題モデルには変更を加えない。

**Structure Decision**: 既存の Web ガントへ、日付分類の純粋な core と日付見出しの描画を追加する。
休日データの読み込みは core の入力へ閉じ込め、UI は日付分類結果だけを受け取る。

## Complexity Tracking

なし。

## 実装停止条件

設計ブランチの docs 変更が人に承認され、設計 PR が main にマージされるまで実装へ進まない。
マージ後は feature ブランチを main に追いつかせ、`/speckit.analyze` を再実行してから実装する。
