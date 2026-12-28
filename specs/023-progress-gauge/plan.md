# Implementation Plan: バーンダウン進捗の横棒表示(progress-gauge)

**Branch**: `feature/progress-gauge` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: [GitHub Issue #109](https://github.com/satoshi256kbyte/task-multi-tracker/issues/109)、
[GitHub Issue #105](https://github.com/satoshi256kbyte/task-multi-tracker/issues/105)、[research.md](research.md)

## Summary

既存の `computeBurndown` を拡張し、今日の理想・計画・実績の残り課題数を同じ尺度で計算する。
ガントでは日付見出しの上に全体の横棒を1本出し、バーンダウンでは全体のチャートを先に出してから、
マイルストーン別・担当者別の横棒を名前順に出す。横棒はボタンとして、対象のチャートを画面内ダイアログで開く。

イナズマ線、「遅れ n 日」、そのスイッチは維持する。ただし、遅れ文字は棒の横に描画せず、遅れた棒の `title` と `aria-label` に入れる。スイッチはイナズマ線だけを隠し、今日の縦線と棒の属性は維持する。

2026-12-28、人の訂正により、design/progress-gauge の `d627886` を正とする。
日付範囲、サービスの印、検索キーワード、既存のバーンダウンの完了日推定と期間上限は、それぞれの現在の契約を維持する。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Vite、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: なし。計算結果、分類、ダイアログの開閉は保存しない

**Testing**: Vitest の core・画面ユニット、fast-check の core プロパティ、Playwright の Web E2E、CSP 検査

**Target Platform**: Node.js 26 の単独コンテナとブラウザー

**Project Type**: Preact + Vite の画面と Hono サーバーを持つ Web アプリ

**Performance Goals**: 課題数を N、分類数を G としたとき、集計は各分類の課題走査を含めて O(N + G) 程度にする。
期間の点生成は既存どおり対象ごとに上限3,660日とする

**Constraints**: 管理ツール、`/api`、DB、MCP の契約を変更しない。CSP の下で動かし、動的な位置と幅は Preact の object style を使う。

**Scale/Scope**: 課題のガントとバーンダウンの画面、`src/core/burndown.ts` と関連テスト、関連する既存のイナズマ線コード・テスト。

## Constitution Check

*GATE: Phase 0 research 前と Phase 1 design 後に確認する。*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 横棒のラベルは保存済み課題の名前と数だけを使い、トークンや URL を作らない |
| II 読み取り専用 | 合格 | 管理ツールへは通信せず、画面内の計算とダイアログだけを行う |
| III API は更新ボタンを押したときだけ | 合格 | 横棒、分類、チャート、ダイアログの操作では `/api` と外部サービスへ要求しない |
| IV ビジネスロジックのユニットテストと E2E テスト | 合格 | 計算を `src/core/` の純粋な関数へ置き、ユニット・プロパティ・画面 E2E で確認する |
| V 品質ゲート | 合格 | 既存の品質ゲートを弱めず、変更後に全ゲートを実行する |
| VI シンプルさ | 合格 | 新しい API、DB、依存、設定を追加せず、既存バーンダウンを拡張する |
| 製品の記述を先に直す | 合格 | 設計ブランチ `design/progress-gauge` のコミットを人が承認した。feature ブランチでは製品の記述を変更していない |

設計後の再判定: 原則 I〜VI は合格。設計ブランチの製品の記述変更は承認済みで、feature ブランチにはコピーしていない。

## Design Feedback

*GATE: `/speckit.tasks` の前に各行へ設計 PR の成果物があり、機能 PR のマージ前に設計 PR がマージされていること。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/機能-見せ方の切り替え.md | シナリオ | `switch-task-view/see-delays-with-lightning-line` を維持し、`switch-task-view/see-progress-gauges` を追加 | 未作成(push 待ち) | 承認済み |
| docs/製品の画面.md | 課題の画面 | 全体横棒、全体チャート、分類別横棒、詳細チャートを追加 | 未作成(push 待ち) | 承認済み |
| docs/画面構成.md | 課題の画面、バーンダウン | 値の定義、目盛り、集計、期間、並び、ダイアログのフォーカス、CSP、通信なしを追加 | 未作成(push 待ち) | 承認済み |
| docs/画面構成.md | イナズマ線 | 既存のイナズマ線、「遅れ n 日」、スイッチを維持し、進捗横棒と併記 | 未作成(push 待ち) | 承認済み |
| .specify/memory/constitution.md | なし | 原則は変えない | - | - |

設計ブランチのコミットは `a025a19`。人の承認を確認済みで、push と設計 PR 作成は人が行う。
設計 PR の本文は、作業リポジトリの `.agents/tasks/web-task-board/design-pr-progress-gauge.md` にある。

## Project Structure

### Documentation (this feature)

```text
specs/023-progress-gauge/
├── spec.md
├── plan.md
├── research.md
└── tasks.md
```

### Source Code (repository root)

```text
src/core/burndown.ts                         # 期間・日別残り・3つの値の純粋な計算
src/core/progress-gauge.ts                   # 分類と横棒用の集計。必要な場合はburndownへ統合
src/web/board/ProgressGauge.tsx               # 3つの値を印と文字で出す操作ボタン
src/web/board/ProgressDialog.tsx              # チャート、期間、3つの値を出す画面内ダイアログ
src/web/board/GanttView.tsx                   # 全体横棒、イナズマ線・遅れ文字・スイッチを同じガントに表示
src/web/board/BurndownView.tsx                # 全体チャートと分類別横棒、ダイアログを出す
src/web/board/BoardPage.tsx                   # 日付範囲前のshownを横棒・チャートへ渡す
src/web/styles.css                            # 横棒、印、ダイアログのスタイル。CSP対応

test/unit/burndown.test.ts                   # 3つの値、期間外、完了日推定のテスト
 test/property/burndown.property.test.ts     # 既存計算と新しい値の不変条件
test/unit/web/board/gantt-view.test.tsx     # 横棒とイナズマ線・スイッチの併記テスト
 test/unit/web/board/burndown-view.test.tsx  # 全体、分類、並び、ダイアログ、フォーカスのテスト
 test/unit/web/board/board-page.test.tsx     # date rangeを横棒へ適用しないテスト
 test/e2e-web/switch-task-view/see-progress-gauges.spec.ts # 新しい製品シナリオ
test/e2e-web/switch-task-view/see-delays-with-lightning-line.spec.ts # 既存シナリオ。横棒との併記を確認

src/core/lightning.ts                       # 既存のイナズマ線計算。今回も維持
 test/unit/lightning.test.ts                 # 既存のイナズマ線計算テスト
 test/property/lightning.property.test.ts    # 既存のイナズマ線プロパティテスト
```

`src/core/progress-gauge.ts` は、既存 `burndown.ts` へ自然に統合できる場合は作らない。
新しいファイルを増やすことより、期間と完了日の決まりを1か所で共有することを優先する。

**Structure Decision**: `BoardPage` の `shown` を共通入力とし、`GanttView` と `BurndownView` は同じ純粋な計算結果を使う。
ダイアログは既存 `RefetchDialog` のフォーカス管理を再利用するが、確認対象は持たず、チャートの詳細を表示する。

## Complexity Tracking

なし。分類別集計が既存のバーンダウン計算より増えるが、課題の入力を分類へ展開するだけであり、新しい保存や API は追加しない。

## 実装停止条件

この Spec は specify、clarify、plan、tasks、analyze、implement と品質ゲートまで完了した。製品の記述は承認済みの設計ブランチを正とし、feature ブランチへコピーしていない。
