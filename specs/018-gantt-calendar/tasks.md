---

description: "ガントチャートの日付見出しと休みの日の実装タスク"
---

# Tasks: ガントチャートの日付見出しと休みの日

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)

**Tests**: `src/core/` の日付列・祝日分類はユニットテストと fast-check のプロパティテストを先に書く。
画面は Preact のユニットテストと Playwright の `switch-task-view/read-gantt-calendar` で確かめる。
祝日データの外部通信がないことも E2E で確認する。

**Gate**: 設計ブランチ `design/gantt-calendar` の docs 変更は人の承認済みで、設計 PR 番号は TBD として人が push する。
Issue #109 により、営業日の「遅れ n 日」とイナズマ線はこのタスクに含めない。

## Phase 1: Setup

- [x] T001 設計 PR の承認後、`feature/gantt-calendar` を `origin/main` に追いつかせ、設計 PR の変更が `plan.md` の Design Feedback と一致することを確認する
- [x] T002 [P] `package.json` に `@holiday-jp/holiday_jp` 2.5.2 を固定して追加し、`pnpm-lock.yaml` を `pnpm install` で更新する。
  MIT License の表示方法と minimumReleaseAge を確認する
- [x] T003 [P] 祝日パッケージが収録する1970〜2050年と、対象外の年を実装仕様へ固定する資料を `specs/018-gantt-calendar/` に残す

**Checkpoint**: 祝日データの依存と設計 PR の反映が確認できる。

## Phase 2: Foundational

- [x] T004 [P] `test/unit/core/gantt-calendar.test.ts` に、日付範囲の全日列、年月の分割、曜日・祝日・今日の分類、
  対象外年の土日判定のテストを追加する。実装前に失敗を確認する
- [x] T005 [P] `test/property/gantt-calendar.property.test.ts` に、日付列の連続性、年月まとまりの被覆、
  同じ入力から同じ分類になることのプロパティテストを追加する。失敗時の seed と path を残す
- [x] T006 `src/core/gantt-calendar.ts` に、祝日データを引数として受ける純粋な日付列生成・年月分割・曜日・祝日・今日の分類関数を実装する(T004、T005 を通す)
- [x] T007 `test/unit/core/gantt-calendar.test.ts` に、祝日名と曜日名を含む `title`・`aria-label` 用の安全な説明文字列のテストを追加する

**Checkpoint**: UI なしで、範囲と日付分類が全ケースで決まる。

## Phase 3: User Story 1 - ガントの日付を棒と照合する(Priority: P1) 🎯 MVP

**Goal**: 月をまたぐガントでも、年月と日の2段の見出しから棒の日付を読める。

**Independent Test**: 月またぎの範囲で、年月のまとまりと全日の列が正しい順序・幅で返ることを core テストで確認する。

### Tests for User Story 1

- [x] T008 [P] [US1] `test/unit/web/board/gantt-view.test.tsx` に、年月の2段と日ごとの見出しが描画され、
  範囲と棒の列が一致するテストを追加する。実装前に失敗を確認する
- [x] T009 [P] [US1] `test/e2e-web/switch-task-view/read-gantt-calendar.spec.ts` に、月またぎの課題を表示して年月の分割と日の見出しを確認する
  E2E を追加する。シナリオ id をテスト名にする

### Implementation for User Story 1

- [x] T010 [US1] `src/web/board/GanttView.tsx` に、既存の `ganttLayoutIn` の範囲から `gantt-calendar.ts` の日付列を作り、
  年月の上段と日の下段を課題本体と同じ列へ描画する
- [x] T011 [US1] `src/web/styles.css` に、年月のまとまりと日の列のグリッド、狭い範囲での横スクロール、明るいテーマと暗いテーマの見出し用スタイルを追加する

**Checkpoint**: 日付見出しと棒の左右端が同じ日を指す。

## Phase 4: User Story 2 - 休みの日と今日を見分ける(Priority: P1)

**Goal**: 土日・祝日・今日が、色以外の説明も含めてガントの見出しと本体で分かる。

**Independent Test**: 土日、祝日、平日、今日を含む範囲で、分類・属性・印・外部通信なしを確認する。

### Tests for User Story 2

- [x] T012 [P] [US2] `test/unit/web/board/gantt-view.test.tsx` に、土日・祝日の見出し属性、休みの日の本体列、
  今日の印、既存の今日の縦線を確認するテストを追加する
- [x] T013 [P] [US2] `test/e2e-web/switch-task-view/read-gantt-calendar.spec.ts` に、土日・祝日・平日・今日を含む表示と、
  祝日データの外部通信が0件であることを確認する E2E を追加する

### Implementation for User Story 2

- [x] T014 [US2] `src/web/board/GanttView.tsx` に、日付分類を見出し属性、曜日・祝日名、今日の印、本体列の分類へ反映する。外部から来る文字は Preact の属性値として安全に渡す
- [x] T015 [US2] `src/web/styles.css` に、土日・祝日・今日の見出しと本体列の背景・印を追加し、明るいテーマと暗いテーマのコントラストを確認する

**Checkpoint**: 休みの日と今日が、見出し・本体・文字属性で一貫して分かる。

## Phase 5: Polish と品質ゲート

- [x] T016 [P] `test/unit/web/board/gantt-view.test.tsx` の既存イナズマ線テストを確認し、営業日計算や線の位置を変更していないことを固定する。Issue #109 の将来作業は追加しない
- [x] T017 [P] スクリーンショットを変更前と変更後の明るいテーマ・暗いテーマで撮り、絶対パスを PR 本文へ記録する。固定ポートの E2E ロックを使い、終了時に解放する
- [x] T018 `/speckit.analyze` の形で spec、plan、tasks、docs、コード、テストの整合性を再確認し、Critical/High を解消する
- [x] T019 品質ゲート `format:check`、`lint`、`check:read-only`、`typecheck`、`test:coverage`、`build`、`test:e2e`、
  変更 Markdown の markdownlint、SCA を通す。検査を弱めない
- [x] T020 実装完了後、`/Users/satoshi/Documents/1_repositories/task-multi-tracker/.agents/tasks/web-task-board/`
  `feature-pr-gantt-calendar.md` に日本語の feature PR 本文を書く。設計 PR 依存、判断、ゲート、
  スクリーンショット、営業日計算の延期を記録する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 日ごとの2段見出し | T004〜T006、T008〜T011 |
| FR-002 月ごとの年月分割 | T004〜T006、T008〜T011 |
| FR-003 土日・祝日の見出しと本体の区別 | T004〜T007、T012〜T015 |
| FR-004 色以外の曜日・祝日説明 | T007、T012、T014 |
| FR-005 今日の印と縦線 | T012、T014、T015 |
| FR-006 祝日表の同梱と外部通信なし | T002、T003、T013、T014 |
| FR-007 未収録年は土日だけ | T004〜T006、T013、T014 |
| FR-008 純粋な日付分類 | T004〜T007 |
| FR-009 営業日計算を変更しない | T016 |
| SC-001 列と棒の日付一致 | T004〜T011 |
| SC-002 休みの日の分類と説明 | T004〜T007、T012〜T015 |
| SC-003 今日の一致 | T012〜T015 |
| SC-004 外部通信なしと未収録年 | T004〜T006、T013〜T014 |
| SC-005 品質ゲート | T018〜T019 |

## 依存と順序

- 設計 PR の承認・マージ → T001 → T002〜T007 → T008〜T015 → T016〜T020。
- T004 と T005 は並行できる。T006 は T004、T005 の失敗確認後に行う。
- T008、T009、T012、T013 は実装前のテストとして並行できるが、同じテストファイルを変更する T008 と T012 は順に行う。
- T010、T011、T014、T015 は同じ画面を変更するため、US1 の実装後に US2 を行う。

## 実装停止条件

すべての実装タスクと品質ゲートを完了した。設計 PR の push とマージは人が行う。

## Analyze (2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Low | `pnpm run test:e2e` は廃止済みの VS Code 拡張機能経路を実行し、`task-multi-tracker.vsix` がないため停止した | 実際の Web 品質ゲート `pnpm run test:e2e:web` を実行し、62件が通った。既存 script の整理は本機能の範囲外 |
| Medium | 既定の43日で日の段の1列が 15px ほどになり、2桁の日の数字が切れて読めなかった。行の中の今日の列にも枠が付き、今日の縦線と重なっていた | 日の数字を小さくし、今日の枠を見出しだけにした。スクリーンショットで確かめた |
| Medium | プロパティテストの範囲が数十年になることがあり、カバレッジの実行で 5 秒の制限を超えた | 範囲を2年までにした |
| Low | 祝日データの同梱により Web の JavaScript bundle が増える | 祝日表を外部通信なしで使う要件を優先し、依存を固定した。SCA と本番依存監査は通った |

Critical と High の指摘はない。Medium の2件は直した。FR-001〜FR-009 と SC-001〜SC-005 は、上の表のタスクで受けた。
Issue #109 の判断どおり、営業日計算とイナズマ線は変更していない。
