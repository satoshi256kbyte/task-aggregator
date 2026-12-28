---

description: "バーンダウン進捗の横棒表示の設計・実装タスク"

---

# Tasks: バーンダウン進捗の横棒表示

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)

**Tests**: `src/core/` の計算はユニットテストと fast-check のプロパティテストを先に書く。
画面は Preact のユニットテストと Playwright の `switch-task-view/see-progress-gauges` で確かめる。
ダイアログのフォーカス、CSP、外部通信なしも E2E で確認する。

**Gate**: 設計ブランチ `design/progress-gauge` の製品の記述変更は人に承認された。feature ブランチでは製品の記述を変更しない。

## Phase 1: Setup

- [X] T001 設計ブランチ `design/progress-gauge` のコミット `a025a19` が人に承認されたことを確認する。
  `plan.md` の Design Feedback は設計 PR 番号「未作成(push 待ち)」、状態「承認済み」とする
- [X] T002 承認済み設計ブランチの製品の記述と画面構成を読み、feature ブランチへコピーせずに実装方針へ反映したことを確認する。
  旧シナリオを維持し、新シナリオを追加する

**Checkpoint**: 製品の振る舞いと画面構成の変更が承認・反映される。

## Phase 2: Foundational の計算とテスト

- [X] T003 [P] `test/unit/burndown.test.ts` に、理想・計画・実績の値、今日が期間の前後にある場合、期限なし課題、完了日推定、
  期間が決まらない場合の「算出不可」、3,660日上限のテストを書く。実装前に失敗を確認する
- [X] T004 [P] `test/property/burndown.property.test.ts` に、値が0から総件数に収まること、実績と計画の対象が同じ入力で決まること、課題の順序を変えても結果が変わらないことのプロパティテストを書く。実装前に失敗を確認する
- [X] T005 [P] `test/unit/core/progress-gauge.test.ts` に、全体・マイルストーン別・担当者別の分類、複数所属の重複計上、未所属の除外、辞書順の並びを確認するテストを書く。必要な場合にファイルを作り、実装前に失敗を確認する
- [X] T006 `src/core/burndown.ts` または必要最小限の `src/core/progress-gauge.ts` に、既存の期間・完了日推定を共有する3つの値と分類の純粋な計算を実装し、T003〜T005を通す

**Checkpoint**: 画面なしで、全体と分類別の値・期間・並びが決まる。

## Phase 3: User Story 1 - ガントで全体の進み具合を見る(Priority: P1)

**Goal**: ガントの上に全体の横棒を出し、押すと全体の詳細チャートを開く。

**Independent Test**: ガントの横棒に3つのラベルが出て、日付範囲を動かしても値が変わらず、押すとダイアログが開くことを確認する。

### Tests for User Story 1

- [X] T007 [P] [US1] `test/unit/web/board/gantt-view.test.tsx` に、全体横棒の位置とラベル、日付範囲を使わない入力、今日の縦線、イナズマ線・「遅れ n 日」・スイッチの併記を確認するテストを書く。赤を確認する
- [X] T008 [P] [US1] `test/unit/web/board/board-page.test.tsx` に、Gantt と gauge が同じ画面の絞り込みを使い、Gantt の日付範囲だけが横棒の入力から除かれることを確認するテストを書く。赤を確認する
- [X] T009 [P] [US1] `test/e2e-web/switch-task-view/see-progress-gauges.spec.ts` に、
  `switch-task-view/see-progress-gauges` のシナリオを、作り物の課題で追加する。
  ガント上の横棒、ラベル、ダイアログ、外部通信なしを確認する

### Implementation for User Story 1

- [X] T010 [US1] `src/web/board/GanttView.tsx` に全体横棒を追加し、既存のイナズマ線、遅れ文字、表示スイッチ、今日の縦線と日付見出しを維持する。横棒、スイッチ、日付見出しの順に置く
- [X] T011 [US1] `src/web/board/BoardPage.tsx` から日付範囲前の `shown` を全体横棒へ渡し、既存の `showLine` 状態とスイッチのコールバックを維持する。既存の一覧とバーンダウンの絞り込みを壊さない
- [X] T012 [US1] `src/web/styles.css` に横棒の目盛り、印の形、文字ラベルを追加する。動的な位置と幅は Preact の object style で指定し、明るいテーマと暗いテーマで文字を読めるようにする

**Checkpoint**: ガントで全体の残り件数を確認でき、既存のイナズマ線 UI と同じガント上で併用できる。

## Phase 4: User Story 2 - バーンダウンで全体と分類別に見る(Priority: P1)

**Goal**: 全体チャートを最初から出し、その下に分類別横棒を並べ、押した分類のチャートを開く。

**Independent Test**: 複数所属と未所属を含む課題で、分類の重複計上、順序、チャートの期間、ダイアログのフォーカスを確認する。

### Tests for User Story 2

- [X] T013 [P] [US2] `test/unit/web/board/burndown-view.test.tsx` に、全体チャートが最初から出ること、マイルストーン別・担当者別の順と辞書順、横棒のラベル、分類別チャートの内容を確認するテストを書く。赤を確認する
- [X] T014 [P] [US2] `test/unit/web/board/progress-dialog.test.tsx` に、`role="dialog"`、`aria-modal`、初期フォーカス、Escape、Tab、Shift+Tab、閉じた後の起点フォーカスを確認するテストを書く。必要な場合にファイルを作り、赤を確認する
- [X] T015 [P] [US2] `test/e2e-web/switch-task-view/see-progress-gauges.spec.ts` に、全体チャート、分類別横棒の並び、分類別ダイアログ、キーボード操作を追加する

### Implementation for User Story 2

- [X] T016 [US2] `src/web/board/BurndownView.tsx` を全体チャート、分類別横棒、分類別チャートのダイアログに拡張する。対象課題は日付範囲前の `shown` を使う
- [X] T017 [US2] `src/web/board/ProgressGauge.tsx` と `src/web/board/ProgressDialog.tsx` を必要最小限で追加する。横棒は button とし、ラベル、値、期間、チャートを安全な文字として出す
- [X] T018 [US2] `src/web/board/BoardPage.tsx` または共通部品に、現在の絞り込みを横棒とバーンダウンへ渡す経路を整える。`/api` と管理ツールへの追加通信を発生させない
- [X] T019 [US2] `src/web/styles.css` に分類別横棒、ダイアログ、グラフ周辺のスタイルを追加する。CSP、キーボードフォーカス、明暗テーマを確認する

**Checkpoint**: 全体と分類別の進み具合を、チャートと横棒から行き来できる。

## Phase 5: 既存イナズマ線との併用確認

- [X] T020 `src/core/lightning.ts` と `test/unit/lightning.test.ts`、`test/property/lightning.property.test.ts` を維持し、既存の点の位置・遅れ日数・順序不変のテストが通ることを確認する。表示側は遅れ文字を属性へ移す
- [X] T021 `test/e2e-web/switch-task-view/see-delays-with-lightning-line.spec.ts` を維持し、イナズマ線、遅れた棒の `title` と `aria-label`、表示スイッチを確認する。棒の横に見える遅れ文字は確認しない
- [X] T022 `src/web/styles.css` のイナズマ線、表示スイッチ専用CSSを維持し、遅れ文字専用CSSは削除する。進捗横棒のCSSと競合しないことを確認する

## Phase 6: Polish と品質ゲート

- [X] T023 [P] `test/e2e-web/screenshots/screens.spec.ts` に、ガント上の全体横棒、バーンダウン全体チャートと分類別横棒、開いたダイアログを足す。変更前と変更後を明るいテーマと暗いテーマで撮る
- [X] T024 `/speckit.analyze` の形で spec、plan、tasks、設計 PR の docs、コード、テストの整合性を確認し、Critical/High を解消する。設計 PR が未承認なら実装を停止する
- [X] T025 品質ゲート `format:check`、`lint`、`check:read-only`、`typecheck`、`test:coverage`、`build`、`test:e2e`、
  変更 Markdown の markdownlint、SCA を通す。検査を弱めない
- [X] T026 `.agents/tasks/web-task-board/feature-pr-progress-gauge.md` に、設計 PR への依存、値の定義、
  イナズマ線との併記、ゲート、スクリーンショットを日本語で記録する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 ガントの全体横棒 | T007〜T012 |
| FR-002 全体チャートと分類別横棒 | T013〜T019 |
| FR-003 3つの値の定義 | T003〜T006、T013、T016 |
| FR-004 目盛りの向きと文字ラベル | T003、T007、T012、T013、T017 |
| FR-005 複数所属と未所属の集計 | T005、T006、T013、T016 |
| FR-006 分類ごとの期間と上限 | T003〜T006、T013、T016 |
| FR-007 分類の並び | T005、T013、T016 |
| FR-008 横棒と詳細ダイアログ | T009、T014、T015、T017 |
| FR-009 ダイアログのフォーカス | T014、T015、T017 |
| FR-010 追加通信なし | T008、T009、T015、T018 |
| FR-011 イナズマ線・遅れ文字・スイッチとの併記 | T007、T010、T020〜T022 |
| FR-012 営業日遅れの非採用 | T003、T006、T020、T021 |
| FR-013 純粋な計算と再計算 | T003〜T006、T008、T018 |
| FR-014 遅れ日数を属性だけに表示 | T007、T020、T021、T022 |
| SC-001 ガント横棒 | T007〜T012 |
| SC-002 全体・分類別表示 | T013〜T019 |
| SC-003 複数所属の計上 | T005、T006、T013 |
| SC-004 ダイアログ操作 | T009、T014、T015、T017 |
| SC-005 追加通信0件 | T008、T009、T015、T018 |
| SC-006 進捗横棒と旧イナズマ線の併記 | T007、T010、T021、T022 |
| SC-007 品質ゲート | T023〜T025 |
| SC-008 遅れ日数の属性表示 | T007、T020、T021、T022 |

## 依存と順序

- T001〜T002(設計 PR の承認・マージ)が先。承認前に T003 以降の実装へ進まない。
- T003〜T006 は計算のテストを先に書き、T006 の実装後に画面へ進む。
- T007〜T012 と T013〜T019 は同じ `BoardPage.tsx` と CSS を変更するため、US1 を先にする。
- T020〜T022 は T010、T016 の利用箇所を確定した後に行う。
- T023〜T026 は実装とテストが完了した後に行う。

## 実装停止条件

実装と品質ゲート、スクリーンショットを完了した。設計 PR は「未作成(push 待ち)」で、feature ブランチからは push しない。

## Analyze (2026-12-28)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | 期間が決まらない分類のダイアログで同じ理由が二重表示された | `ProgressDialog` から重複表示を削除し、`BurndownChart` の理由表示だけを残した |
| Medium | 小数の理想値をそのまま表示すると長くなり、横棒のラベルが読みにくかった | 理想値の表示を小数1桁までに丸め、末尾の0を省略した |
| Medium | 既存のビルド成果物を使ったE2Eでは、復元前のイナズマ線が表示されなかった | 実装後に `pnpm run build` を実行してから、固定ポートでE2Eを再実行した |
| Low | GitHub fixture のマイルストーン別チャートが期間なしになった | スクリーンショット fixture のマイルストーンに期限を追加し、ポップアップのチャートを表示した |

Critical と High の指摘はない。既存のイナズマ線のコード、CSS、unit、property、E2E を維持し、進捗横棒と併記した。

フルE2Eは `TMT_E2E_PORT_BASE=23080 pnpm run test:e2e` で73件すべて通過した。既知のIssue #116の症状による失敗は発生していない。

## Analyze (レイアウト修正 2026-12-28)

| 指摘 | 対応 |
| --- | --- |
| 行ごとに横棒の幅が変わる | 名前、固定幅の横棒、固定幅の値列によるグリッドへ変更し、E2Eで全トラック幅が一致することを確認 |
| 右端が「総件数」だけだった | 各グループの実際の総件数を表示 |
| 同じ値の印が重なる | 理想・計画・実績を3本の縦レーンへ分離し、ビューごとの凡例を追加 |
| 理想値の桁数が多い | ゲージと読み上げラベルの理想値を小数1桁までに整形。ダイアログは既存の詳細値を維持 |

| High | 削除方針を訂正 | d627886に合わせ、線・遅れ文字・スイッチ・関連テストを復元し、横棒と併記 |
| High | 遅れ文字の表示方針を訂正 | 棒の `title` と `aria-label` に移し、見える文字要素を削除 |
