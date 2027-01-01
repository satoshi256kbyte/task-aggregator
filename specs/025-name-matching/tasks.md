# Tasks: 課題の画面から担当者を名寄せする

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、[contracts/name-matching-ui.md](contracts/name-matching-ui.md)

**Tests**: constitution 原則 IV により、ユニットテスト、プロパティベーステスト、E2E を先に書き、失敗を確かめてから実装する。
E2E の名前は、製品の記述にあるシナリオの id にそろえる。

## Phase 1: Setup

- [x] T001 `specs/025-name-matching/plan.md` の Design Feedback と `design/name-matching` の設計コミットを確認し、
  設計 PR `FEATURE_PR` の承認・マージ前は実装を開始しないことを確認する
- [x] T002 `specs/025-name-matching/` の設計 PR マージ後、`feature/name-matching` を `origin/main` に追いつけ、
  `spec.md`、`plan.md`、設計文書、実装対象の責務が一致することを確認する

## Phase 2: Foundational

- [x] T003 [P] `test/unit/core/name-matching.test.ts` に、担当者の表示名から表記を集める変換、重複除去、空値・上限・未知の種類の拒否テストを書き、赤を確かめる
- [x] T004 [P] `test/property/name-matching.property.test.ts` に、表示名の選択順や同じ表示名の重複に左右されず表記集合が同じになるプロパティを書き、赤を確かめる
- [x] T005 [P] `test/unit/core/assignee.test.ts` と `test/unit/core/view-state.test.ts` に、対応表の全表記、自動の組の全表記、決まらない表記が表示用選択肢へ正しく結び付くテストを書き、赤を確かめる
- [x] T006 `src/core/messages.ts` と `src/core/assignee.ts` に、表示名と構成する元の表記を運ぶ担当者選択肢の型と生成に必要な共有契約を追加する。
  既存の `assigneeNames`、検索、集計、MCP の読み取り意味は変えない
- [x] T007 `src/core/name-matching.ts` に、`version`、`kind`、`spellings` を持つ種類付き受け渡しデータの正規化・検査・JSON変換を追加する。
  表記は重複なし、空文字なし、既存設定の上限以内とし、値をエラー文やログへ出さない
- [x] T008 `src/core/view-state.ts` に、対応表の人は `accounts` の全表記、自動の組は `spellings` の全表記を担当者選択肢へ結び付ける処理を追加する。
  既存の担当者名の表示順と名寄せ結果を維持する

**Checkpoint**: 課題の画面が表示名と元の表記集合を持ち、受け渡しデータを安全に検査できる。

## Phase 3: User Story 1 - 課題の画面で担当者の表記を選ぶ (Priority: P1)

**Goal**: ガントチャートと一覧で名寄せを始め、表示されている担当者名を選択して設定へ渡せる表記集合を作る。

**Independent Test**: ガントと一覧で名寄せを始め、複数の担当者名をマウスとキーボードで選ぶ。
選択状態、選択件数、既存の名寄せ単位の全表記を確認し、管理ツールへの要求がないことを確認する。

### Tests for User Story 1

- [x] T009 [P] [US1] `test/unit/web/board/gantt-view.test.tsx` に、通常表示の担当者名、名寄せ中の選択ボタン、
  `aria-pressed`、Enter/Space 操作、既存の組の全表記選択を確かめるテストを書く。赤を確かめる
- [x] T010 [P] [US1] `test/unit/web/board/task-list.test.tsx` に、担当列の名寄せボタン、課題文脈を含む accessible name、選択と解除、選択件数を確かめるテストを書く。赤を確かめる
- [x] T011 [P] [US1] `test/unit/web/board/board-page.test.tsx` に、名寄せ開始、選択の保持、「名寄せを保存」の無効化、取り消し、
  課題 API と外部サービスへの要求0件を確かめるテストを書く。赤を確かめる
- [x] T012 [P] [US1] `test/e2e-web/match-assignees/start-from-board.spec.ts` に、
  `match-assignees/start-from-board` のシナリオを実装し、
  `test/e2e-web/match-assignees/select-names-accessibly.spec.ts` に `match-assignees/select-names-accessibly` を実装し、
  ガント・一覧の選択とキーボード操作を確かめる。赤を確かめる

### Implementation for User Story 1

- [x] T013 [US1] `src/web/board/BoardPage.tsx` に、名寄せモード、表示名単位の選択状態、選択済み表記の重複除去、選択件数、「名寄せを保存」「名寄せをやめる」を実装する。名寄せ中以外の既存操作と表示を変えない
- [x] T014 [P] [US1] `src/web/board/GanttView.tsx` に、課題行の担当者名を文字として表示し、名寄せ中だけ accessible name と
  `aria-pressed` を持つ選択ボタンにする。ガントの行高さと既存の線の位置を壊さない
- [x] T015 [P] [US1] `src/web/board/TaskList.tsx` に、担当列の名前を名寄せ中だけ選択ボタンにする表示を追加し、既存の一覧選択・コピー・並べ替えを維持する
- [x] T016 [US1] `src/web/board/BoardPage.tsx` と `src/web/name-matching-store.ts` に、検査済みの受け渡しデータを同じタブの
  `sessionStorage` に置いて `/settings` へ移る処理を実装する。URL、履歴、ログ、外部サービス要求へ表記を出さず、
  書き込み失敗時は画面に通知する
- [x] T017 [P] [US1] `src/web/styles.css` に、名寄せ中の操作領域、選択状態、キーボードフォーカス、選択件数の表示を追加し、明るいテーマと暗いテーマで色だけに頼らない表示にする

**Checkpoint**: ガントと一覧から担当者の表記を選べ、保存操作で設定へ移れる。課題の画面では設定保存も外部サービス通信も起きない。

## Phase 4: User Story 2 - 選んだ表記を設定の対応表で保存する (Priority: P1)

**Goal**: 受け渡した表記を担当者の対応表の新しい行へ入れ、利用者が名前を付けて既存の設定保存で保存できるようにする。

**Independent Test**: 受け渡しデータを用意して設定の画面を開き、担当者タブに表記入りの新しい行が出ることを確認する。
名前を入力して保存し、既存の `PUT /api/settings` が1回だけ呼ばれることと、保存しない場合に変更が失われることを確認する。

### Tests for User Story 2

- [x] T018 [P] [US2] `test/unit/web/name-matching-store.test.ts` に、`sessionStorage` の正常値、未知の形、空値、上限超過、
  読み書き失敗、1回だけの消費を確かめるテストを書く。赤を確かめる
- [x] T019 [P] [US2] `test/unit/web/settings/settings-page.test.tsx` に、受け渡し後の members タブ選択、新しい行の表記、空の名前、
  dirty 表示、既存保存 API の1回呼び出し、未保存時の離脱を確かめるテストを書く。赤を確かめる
- [x] T020 [P] [US2] `test/unit/web/settings/members-table.test.tsx` に、受け渡し表記が文字として input に入り、HTML として解釈されず、
  既存の行編集・削除と共存することを確かめるテストを書く。赤を確かめる
- [x] T021 [P] [US2] `test/unit/web/app.test.tsx` に、課題から設定への遷移、通常の `/settings` の表示、設定保存後のナビゲーション再取得を確かめるテストを書く。赤を確かめる
- [x] T022 [P] [US2] `test/e2e-web/edit-settings/save-picked-assignee-spellings.spec.ts` に、
  `edit-settings/save-picked-assignee-spellings` のシナリオを実装し、新しい行への反映、名前付き保存、再表示を確かめる。赤を確かめる

### Implementation for User Story 2

- [x] T023 [US2] `src/web/name-matching-store.ts` に、種類付き handoff の `sessionStorage` 読み書き、形の検査、
  1回だけの消費を実装する。表記を URL、ログ、エラー本文へ出さない
- [x] T024 [US2] `src/web/settings/SettingsPage.tsx` に、設定読み込み後の handoff 消費、担当者タブの選択、
  members 下書き末尾への名前空欄の新規行追加を実装する。既存の dirty、離脱確認、外部変更、409/422、
  `PUT /api/settings` を再利用する
- [x] T025 [US2] `src/web/settings/MembersTable.tsx` に、受け渡しで追加された行を既存の編集、表記削除、行削除、
  表記追加と同じ部品で表示する。表記と名前は文字として扱い、既存行への直接追加は実装しない
- [x] T026 [US2] `src/web/App.tsx` に、課題画面から設定画面への遷移と既存の設定保存後ナビゲーション再取得を接続する。通常の設定リンクと通常起動の表示を変えない
- [x] T027 [P] [US2] `src/web/styles.css` に、受け渡し後の設定タブ、新しい行、保存していない変更の表示が既存テーマとキーボードフォーカス規則に従うスタイルを追加する

**Checkpoint**: 選んだ表記を打ち直さず、設定の対応表へ名前付きで保存できる。未保存の変更は既存の設定画面と同じく失われる。

## Phase 5: Polish と品質ゲート

- [x] T028 [P] `test/property/name-matching.property.test.ts` と既存の `test/property/*` を更新し、タスク順序、サービス順、
  重複表示が変わっても表記集合と既存の名寄せ結果が変わらないことを確認する
- [x] T029 [P] `test/unit/core/assignee.test.ts`、`test/unit/core/view-state.test.ts`、`test/unit/web/board/*`、
  `test/unit/web/settings/*` の既存テストを更新し、名寄せモードが通常表示、検索、集計、MCP 読み取りを壊さないことを確認する
- [x] T030 [P] `test/e2e-web/screenshots/screens.spec.ts` に、担当者名を表示するガントと一覧、名寄せ後の設定画面の明るいテーマ・暗いテーマの証跡を追加する
- [x] T031 `CONTRIBUTING.md` と `docs/品質.md` に従い、format:check、lint、check:read-only、typecheck、
  test:coverage、build、test:e2e、markdownlint、SCA、SAST を通す。検査を弱めない
- [x] T032 `specs/025-name-matching/spec.md`、`plan.md`、`tasks.md`、設計 PR の文書、コードの食い違いを
  `/speckit.analyze` の形で確認し、Critical/High がないことを確認する
- [x] T033 `.agents/tasks/web-task-board/feature-pr-name-matching.md` に機能 PR の本文を日本語で書き、
  設計 PR `FEATURE_PR` への依存、担当者名の選択、設定保存、画面証跡を記載する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001〜FR-005 名寄せ開始、選択、全表記、無効化 | T003〜T015 |
| FR-006〜FR-009 一時データ、設定下書き、異常値 | T007、T016、T018〜T026 |
| FR-010〜FR-013 文字表示、既存保存、取り消し | T009〜T017、T019〜T027 |
| FR-014〜FR-015 種類付き境界と対象外 | T007、T023、T032 |
| SC-001〜SC-003 画面選択と全表記 | T004〜T015、T028〜T029 |
| SC-004〜SC-005 設定保存とアクセシビリティ | T009〜T027 |
| SC-006〜SC-008 文字、安全境界、未保存 | T007、T016、T018〜T026 |
| SC-009 後続再利用境界 | T007、T023、T032 |

## 依存と順序

- T001〜T002 の設計文書承認・マージが実装開始の前提である。承認前に実装へ進めない。
- T003〜T008 で共有型、表示選択肢、受け渡しデータを整える。
- US1 の T009〜T017 で課題画面の選択と handoff を成立させる。
- US2 の T018〜T027 は T003〜T008 に依存し、US1 の handoff 契約を受け取る。
- T028〜T033 は US1・US2 完了後に行う。T032 の analyze で Critical/High が残る場合は実装へ進まない。

## Parallel Opportunities

- T003〜T005 は異なるテスト対象で並列に赤を確認できる。
- US1 の T009〜T012 は異なるテストファイルで並列に書ける。T014、T015、T017 も異なるファイルで並列に進められる。
- US2 の T018〜T022 は異なるテストファイルで並列に書ける。T025、T027 は T024 の設計契約確定後に並列に進められる。
- T028〜T030 は実装完了後に並列に進められる。

## Implementation Strategy

### MVP First (User Story 1 only)

1. T001〜T008 で設計承認待ちを確認し、表示名と表記集合の共有契約を整える。
2. T009〜T017 でガント・一覧の名寄せ選択と settings handoff を成立させる。
3. 課題画面から設定画面へ表記を渡し、管理ツールへ要求しないことを独立確認する。

### Incremental Delivery

1. US1 で名寄せを開始し、担当者名を選択して設定へ移る。
2. US2 で設定の新しい行へ反映し、名前を付けて既存保存で保存する。
3. T028〜T033 で回帰、画面証跡、品質ゲート、analyze を通す。
4. Issue #86 のマイルストーン名寄せは別 Spec で設計する。

## Notes

- `[P]` は異なるファイルで進められ、未完了の別タスクに依存しない作業を示す。
- E2E のシナリオ id は `docs/機能-担当者の名寄せ.md` と `docs/機能-設定の編集.md` の記述にそろえる。
- 製品の記述と画面構成の設計 PR がマージされるまで、実装・テストのコード変更は開始しない。

## 実装後の整合確認(analyze 相当)

実施日: 2026-12-29。`spec.md`、`plan.md`、`tasks.md`、設計文書(`docs/`)、コードを突き合わせた。

| 重大度 | 内容 | 扱い |
| --- | --- | --- |
| Critical | なし | - |
| High | なし | - |
| Medium | 名寄せの一時データの読み書きを、課題の画面と設定の画面で共有するため、`src/web/board/name-matching.ts` と `src/web/settings/name-matching.ts` の2つに分けず `src/web/name-matching-store.ts` に1つにした | 実装の置き場所の変更。要件への影響なし。T016、T018、T023 のパスを直した |
| Medium | E2E の置き場所を、シナリオの id の機能名に合わせ `match-assignees/` と `edit-settings/` にした(tasks.md の初期案は `view-project-tasks/`) | T012、T022 のパスを直した |
| Medium | 既存テスト `test/unit/server/board.test.ts` が「元の表記は state に入らない」と固定していた。FR-004 は表示名を構成する全表記の受け渡しを求めるため、元の表記を `assigneeChoices` だけに入れる形に直した。MCP には出さない(`test/unit/mcp/tasks.test.ts` で固定) | 設計どおり。画面へ送る内容の変更として PR 本文に記載 |
| Low | `TaskView.assigneeChoices` は任意の項目。サーバーは常に付ける。既存の画面のテストの課題を書き換えないため | `messages.ts` に shortcut として記載 |

要件の対応: FR-001〜FR-015 と SC-001〜SC-009 は、上の「要件と作業の対応」の作業とテストで満たしている。
マイルストーンの名寄せ(Issue #86)と既存の行への直接追加は実装していない(FR-015)。
