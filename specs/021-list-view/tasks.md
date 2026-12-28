# Tasks: 一覧の操作と課題・PR/MRのつながりを見直す

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、[contracts/list-controls.md](contracts/list-controls.md)

**Tests**: constitution 原則 IV により、純粋な関係整理と開く対象の判定はユニット・プロパティベーステストを先に書き、
画面の振る舞いは製品シナリオのIDに対応するE2Eを先に書く。実装前に赤を確かめる。

## Phase 1: Setup

- [ ] T001 設計ブランチ `design/list-view` の製品の記述と `docs/画面構成.md` の変更が、人の承認を得てマージされたことを確かめ、
  `plan.md` の Design Feedback の状態と設計PRを更新する
- [ ] T002 [P] `specs/021-list-view/checklists/requirements.md` の要件品質確認を行い、未解決の `[NEEDS CLARIFICATION]` がないことを確かめる

## Phase 2: Foundational

- [ ] T003 [P] `test/unit/core/branches.test.ts` に、課題とPR/MRの双方の関係、本文・コメントの強さ、複数課題への重複表示、
  見えない相手の除外のテストを書く。赤を確かめる
- [ ] T004 [P] `test/property/branches.property.test.ts` に、入力順を変えても関係の集合が変わらないこと、
  1つのPR/MRがつながった課題の数だけ関係を持つことのプロパティを書く。赤を確かめる
- [ ] T005 [P] `test/unit/web/board/board-page.test.tsx` に、表示行の全選択・全解除・途中状態・0行時の無効化、
  `openUrl` のない行と10件上限、ブラウザー拒否のテストを書く。赤を確かめる
- [ ] T006 [P] `test/unit/web/board/task-list.test.tsx` に、「リンク」列がないこと、タスク名横のコピーアイコン、
  関係の相互表示、リンクの有無、アクセシブルな名前のテストを書く。赤を確かめる

## Phase 3: User Story 1 - 一覧を横に広くして1件のリンクをコピーする (Priority: P1)

**Goal**: 列を1つ減らし、タスク名の隣のコピーアイコンと課題・PR/MRの相互関係を一覧に出す。

**Independent Test**: `copy-task-links/copy-one-link` と `switch-task-view/see-pull-requests-under-their-tasks` の作り物のデータで、
列、コピー、双方の関係、リンクのない相手の文字表示を確認する。

### Tests for User Story 1

- [ ] T007 [P] [US1] `test/unit/web/board/task-list.test.tsx` で、課題行のPR/MR関係とPR/MR行の課題関係を、
  本文由来・コメント由来の文字または読み上げで区別できることを追加確認する
- [ ] T008 [US1] `test/e2e-web/view-project-tasks/see-pull-requests-under-their-tasks.spec.ts` に、
  `switch-task-view/see-pull-requests-under-their-tasks` の一覧表示とガント表示の関係を追加する

### Implementation for User Story 1

- [ ] T009 [US1] `src/core/branches.ts` に、既存の `Link` と表示中タスクから双方の `listRelationships` を導出する純粋な関数を追加する
- [ ] T010 [US1] `src/web/board/TaskList.tsx` に、`listRelationships` の結果をタスク欄へ字下げして表示し、
  `openUrl` がある相手だけ `target="_blank"` と `rel="noopener noreferrer"` のリンクにする
- [ ] T011 [US1] `src/web/board/TaskList.tsx` の一覧見出しから「リンク」列を削除し、タスク名の隣へ、
  `openUrl` がある行だけ課題名を含むアクセシブルなコピーアイコンを移す
- [ ] T012 [US1] `src/web/board/BoardPage.tsx` から `TaskList` へ既存の `links` と表示中タスクを渡し、
  管理ツールへの通信なしで関係を描画する
- [ ] T013 [US1] `src/web/styles.css` に、タスク名横のコピーアイコンと字下げした関係表示を追加し、
  キーボードフォーカスと明暗テーマの既存CSS変数を守る

**Checkpoint**: 一覧の列が減り、課題とPR/MRの関係を双方から確認でき、1件のコピーが使える。

## Phase 4: User Story 2 - 見えている課題を見出しから選ぶ (Priority: P1)

**Goal**: 「選ぶ」列の見出しで、現在見えている行を全選択・全解除できるようにする。

**Independent Test**: `copy-task-links/select-all-visible` の作り物の一覧で、全選択、全解除、途中状態、0行時の無効化を確認する。

### Tests for User Story 2

- [ ] T014 [P] [US2] `test/unit/web/board/board-page.test.tsx` に、表示行がすべて未選択・一部選択・全選択・0行のときの
  見出しチェックの `checked`、`indeterminate`、`disabled`、`aria-label` を追加する
- [ ] T015 [P] [US2] `test/e2e-web/view-project-tasks/select-all-visible.spec.ts` に、
  `copy-task-links/select-all-visible` の見出しチェックによる全選択・全解除・途中状態と、上部ボタンがないことを追加する

### Implementation for User Story 2

- [ ] T016 [US2] `src/web/board/BoardPage.tsx` に、現在の `listTasks` と `selected` から見出しチェックの状態を導出し、
  表示行だけを選択・解除する処理を追加する
- [ ] T017 [US2] `src/web/board/TaskList.tsx` に、見出しチェックの参照を受けて `indeterminate` を描画ごとに同期し、
  行の選択欄と見出しのアクセシブルな名前を整える
- [ ] T018 [US2] `src/web/board/BoardPage.tsx` から「見えている課題をすべて選ぶ」ボタンを削除し、
  選択したリンクのコピー操作を見出しチェックと同じ選択集合で動かす

**Checkpoint**: 見出しのチェックで見えている行だけを選択でき、既存のまとめコピーが同じ選択集合を使う。

## Phase 5: User Story 3 - 選んだ課題をブラウザーで開く (Priority: P1)

**Goal**: 選択した元のページを最大10件まで新しいタブで開き、対象外と失敗の件数を知らせる。

**Independent Test**: `switch-task-view/open-selected-tasks-in-browser` の作り物の一覧で、`openUrl` の有無、10件上限、
`window.open` の拒否件数、選択維持を確認する。

### Tests for User Story 3

- [ ] T019 [P] [US3] `test/unit/web/board/board-page.test.tsx` に、表示順の対象選択、`openUrl` なしのスキップ、
  10件上限、`window.open` の `noopener,noreferrer`、戻り値 `null` の拒否件数と通知を追加する
- [ ] T020 [P] [US3] `test/e2e-web/view-project-tasks/open-selected-tasks-in-browser.spec.ts` に、
  `switch-task-view/open-selected-tasks-in-browser` の新しいタブ、上限、対象外件数、ブラウザー拒否の通知を追加する

### Implementation for User Story 3

- [ ] T021 [US3] `src/web/board/BoardPage.tsx` に「選んだ課題をブラウザで開く」操作を追加し、
  見えている選択行の `openUrl` だけを一覧順に最大10件まで `window.open` する
- [ ] T022 [US3] `src/web/board/BoardPage.tsx` に、開けた件数、`openUrl` なし、上限超過、ブラウザー拒否の件数を、
  選択を変えず `role="status"` で通知する処理を追加する
- [ ] T023 [US3] `src/web/styles.css` に、ブラウザーで開く操作と通知の配置を追加し、無効状態とキーボードフォーカスを既存の操作と揃える

**Checkpoint**: 選択した課題を安全なURLだけで開き、上限とブラウザーの拒否を利用者へ伝えられる。

## Phase 6: User Story 4 - 絞り込み後の選択を安全に扱う (Priority: P2)

**Goal**: 絞り込みで見えなくなった課題を、コピーやブラウザーで開く対象から外す。

**Independent Test**: `copy-task-links/drop-hidden-selection` の作り物の一覧で、検索、サービス、札、日付の変更後に、
非表示行の選択が外れ、まとめ操作に含まれないことを確認する。

### Tests for User Story 4

- [ ] T024 [P] [US4] `test/unit/web/board/board-page.test.tsx` に、検索、サービス、札、日付の変更で見えなくなった行の選択が外れ、
  コピーとブラウザーで開く対象から除かれることを追加する
- [ ] T025 [P] [US4] `test/e2e-web/view-project-tasks/drop-hidden-selection.spec.ts` に、
  `copy-task-links/drop-hidden-selection` の選択解除とまとめ操作の対象確認を追加する

### Implementation for User Story 4

- [ ] T026 [US4] `src/web/board/BoardPage.tsx` の既存の表示キー同期を、コピーとブラウザーで開く両方の対象へ適用し、
  絞り込みで消えたIDを必ず選択から外す
- [ ] T027 [US4] `src/web/board/TaskList.tsx` の関係表示を現在表示中のタスクだけで導出し、
  サービス、検索、札、日付で隠れた相手を関係欄から外す

**Checkpoint**: 見えていない課題と関係相手が、まとめ操作と一覧の関係表示へ混入しない。

## Phase 7: Polish と品質ゲート

- [ ] T028 [P] `test/e2e-web/screenshots/screens.spec.ts` に、変更後の一覧を明るいテーマと暗いテーマで撮るケースを追加する
- [ ] T029 `docs/品質.md` のシナリオ対応に従い、追加E2Eの名前が製品記述のシナリオIDと一致することを確認する
- [ ] T030 `specs/021-list-view/spec.md`、`plan.md`、`tasks.md`、設計PRの変更案、コードの要件対応を
  `/speckit.analyze` の形式で再確認し、CriticalとHighの指摘を解消する
- [ ] T031 `specs/021-list-view/quickstart.md` の操作を実装後に実行し、format、lint、typecheck、coverage、mutation、
  build、E2E、Markdown、gitleaks、SCA、SASTの既存品質ゲートを弱めずに通す
- [ ] T032 `.agents/tasks/web-task-board/feature-pr-list-view.md` に、変更理由、設計PRへの依存、
  シナリオ対応、スクリーンショットの貼り付け欄を日本語で記録する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001、FR-002 コピー列削除と1件コピー | T006〜T013 |
| FR-003、FR-004 見出しチェックと表示行だけの選択 | T005、T014〜T018 |
| FR-005 既存のまとめコピーを残す | T018、T024、T026 |
| FR-006、FR-007、FR-008、FR-009 ブラウザーで開く、上限、通知、選択維持 | T005、T019〜T023 |
| FR-010 見えない選択を外す | T005、T024〜T027 |
| FR-011、FR-012 課題とPR/MRの相互関係 | T003、T004、T007〜T013、T027 |
| FR-013 管理ツールへ通信しない | T008、T015、T020、T025、T031 |
| FR-014 文字表示、キーボード、読み上げ | T006、T007、T014、T017、T019、T023 |
| FR-015 親子関係を対象外にする | T001、T030 |
| SC-001、SC-002、SC-003、SC-004 列、コピー、選択、ブラウザーで開く | T008、T015、T020、T028、T031 |
| SC-005、SC-006、SC-007、SC-008 関係、非表示選択、通信なし、アクセシビリティ | T008、T015、T020、T025、T028、T031 |

## Dependencies & Execution Order

- T001の設計PR承認・マージが、実装作業の開始条件である。T002〜T006の検査準備は設計承認後に実施する。
- T003とT004は同じ純粋な関係仕様を別の検査層で確認し、T009より先に赤を確かめる。
- US1とUS2は `TaskList.tsx` と `BoardPage.tsx` を共有するため、US1の関係表示と列変更を先に行い、US2の見出し操作を続ける。
- US3はUS2の選択集合を使うためUS2のあとに行う。US4は既存の絞り込み同期との統合を最後に行う。
- T028〜T032は全ユーザーストーリーの実装後に行う。

## Parallel Opportunities

- T003、T004、T005、T006は別ファイルのテストなので並列に進められる。
- T007とT008はUS1のテストとして並列に進められる。T009の実装は両方が赤になったあとに始める。
- T014とT015、T019とT020、T024とT025はそれぞれユニットとE2Eで並列に進められる。
- T028とT029は実装完了後、別ファイルで並列に進められる。
- `BoardPage.tsx` と `TaskList.tsx` を同時に編集する作業は、選択集合の契約を確認してから直列に行う。

## Implementation Strategy

### MVP First

1. T001で設計PRの承認とマージを確認する。
2. T003〜T013で、列削除、1件コピー、課題とPR/MRの関係表示を完成させる。
3. T008のE2EでUS1を独立検証する。
4. T014〜T018で見出し選択を追加し、T015でUS2を検証する。
5. T019〜T023でブラウザーで開く操作を追加し、T020でUS3を検証する。

### Incremental Delivery

1. US1で一覧の幅と関係表示を変える。
2. US2で見えている行の選択を見出しへ移す。
3. US3で複数の元ページを開く。
4. US4で絞り込みとまとめ操作の境界を検証する。
5. T028〜T032で品質ゲートとPR本文を整える。

## Analyze (2026-12-28)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | Issue #120の本文には親子関係も含まれていたが、Issue #104が親子関係のデータと表示を担当するため、範囲が衝突しうる | specのClarifications Q4、FR-015、Edge Cases、planのDesign Feedbackで親子関係を明示的に対象外にした |
| Medium | ポップアップ制限時の扱いが未決定だった | specのClarifications Q2で上限10件、上限超過とブラウザー拒否の件数通知を決め、FR-008〜FR-009とT019〜T022へ反映した |
| Medium | 既存の `links` はガント用として定義され、一覧での双方表示の契約がなかった | specのClarifications Q3、data-model、contracts、T003〜T013で一覧の導出・表示・テストを定義した |
| Low | 既存の製品シナリオ `copy-task-links/select-all-visible` は上部ボタンを前提にしていた | 設計PRの製品記述変更案で、見出しチェックと途中状態へ更新した。シナリオIDは維持した |
| Medium | Design Feedbackの設計PR番号は、pushとPR作成前のため未確定だった | `design/list-view` を変更先として記録し、planの状態を承認待ちにした。T001を実装開始条件にした |

CriticalとHighの指摘はない。FR-001〜FR-015、SC-001〜SC-008は要件と作業の対応表に入り、親子関係と設計承認待ちを実装へ混ぜていない。

## Notes

- `[P]` は別ファイルで依存がなく、並列に進められる作業を示す。
- このタスクはSpec Kit成果物の作成までで止まり、T009以降の実装、push、PR作成、Issue編集は実施しない。
