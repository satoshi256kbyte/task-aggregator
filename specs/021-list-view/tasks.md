# Tasks: 一覧の操作と課題・PR/MRのつながりを見直す

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、[contracts/list-controls.md](contracts/list-controls.md)

**Tests**: constitution 原則 IV により、純粋な関係整理と開く対象の判定はユニット・プロパティベーステストを先に書き、
画面の振る舞いは製品シナリオのIDに対応するE2Eを先に書く。実装前に赤を確かめる。

## Phase 1: Setup

- [X] T001 設計ブランチ `design/list-view` の製品の記述と `docs/画面構成.md` の変更が、人の承認を得てマージされたことを確かめ、
  `plan.md` の Design Feedback の状態と設計PRを更新する
- [X] T002 [P] `specs/021-list-view/checklists/requirements.md` の要件品質確認を行い、未解決の `[NEEDS CLARIFICATION]` がないことを確かめる

## Phase 2: Foundational

- [X] T003 [P] `test/unit/core/branches.test.ts` に、課題とPR/MRの双方の関係、本文・コメントの強さ、複数課題への重複表示、
  見えない相手の除外のテストを書く。赤を確かめる
- [X] T004 [P] `test/property/branches.property.test.ts` に、入力順を変えても関係の集合が変わらないこと、
  1つのPR/MRがつながった課題の数だけ関係を持つことのプロパティを書く。赤を確かめる
- [X] T005 [P] `test/unit/web/board/board-page.test.tsx` に、表示行の全選択・全解除・途中状態・0行時の無効化、
  `openUrl` のない行と10件上限、ブラウザー拒否のテストを書く。赤を確かめる
- [X] T006 [P] `test/unit/web/board/task-list.test.tsx` に、「リンク」列がないこと、タスク名横のコピーアイコン、
  関係の相互表示、リンクの有無、アクセシブルな名前のテストを書く。赤を確かめる

## Phase 3: User Story 1 - 一覧を横に広くして1件のリンクをコピーする (Priority: P1)

**Goal**: 列を1つ減らし、タスク名の隣のコピーアイコンと課題・PR/MRの相互関係を一覧に出す。

**Independent Test**: `copy-task-links/copy-one-link` と `switch-task-view/see-pull-requests-under-their-tasks` の作り物のデータで、
列、コピー、双方の関係、リンクのない相手の文字表示を確認する。

### Tests for User Story 1

- [X] T007 [P] [US1] `test/unit/web/board/task-list.test.tsx` で、課題行のPR/MR関係とPR/MR行の課題関係を、
  本文由来・コメント由来の文字または読み上げで区別できることを追加確認する
- [X] T008 [US1] `test/e2e-web/switch-task-view/see-pull-requests-under-their-tasks.spec.ts` に、
  `switch-task-view/see-pull-requests-under-their-tasks` の一覧表示とガント表示の関係を追加する

### Implementation for User Story 1

- [X] T009 [US1] `src/core/branches.ts` に、既存の `Link` と表示中タスクから双方の `listRelationships` を導出する純粋な関数を追加する
- [X] T010 [US1] `src/web/board/TaskList.tsx` に、`listRelationships` の結果をタスク欄へ字下げして表示し、
  `openUrl` がある相手だけ `target="_blank"` と `rel="noopener noreferrer"` のリンクにする
- [X] T011 [US1] `src/web/board/TaskList.tsx` の一覧見出しから「リンク」列を削除し、タスク名の隣へ、
  `openUrl` がある行だけ課題名を含むアクセシブルなコピーアイコンを移す
- [X] T012 [US1] `src/web/board/BoardPage.tsx` から `TaskList` へ既存の `links` と表示中タスクを渡し、
  管理ツールへの通信なしで関係を描画する
- [X] T013 [US1] `src/web/styles.css` に、タスク名横のコピーアイコンと字下げした関係表示を追加し、
  キーボードフォーカスと明暗テーマの既存CSS変数を守る

**Checkpoint**: 一覧の列が減り、課題とPR/MRの関係を双方から確認でき、1件のコピーが使える。

## Phase 4: User Story 2 - 見えている課題を見出しから選ぶ (Priority: P1)

**Goal**: 「選ぶ」列の見出しで、現在見えている行を全選択・全解除できるようにする。

**Independent Test**: `copy-task-links/select-all-visible` の作り物の一覧で、全選択、全解除、途中状態、0行時の無効化を確認する。

### Tests for User Story 2

- [X] T014 [P] [US2] `test/unit/web/board/board-page.test.tsx` に、表示行がすべて未選択・一部選択・全選択・0行のときの
  見出しチェックの `checked`、`indeterminate`、`disabled`、`aria-label` を追加する
- [X] T015 [P] [US2] `test/e2e-web/copy-task-links/select-all-visible.spec.ts` に、
  `copy-task-links/select-all-visible` の見出しチェックによる全選択・全解除・途中状態と、上部ボタンがないことを追加する

### Implementation for User Story 2

- [X] T016 [US2] `src/web/board/BoardPage.tsx` に、現在の `listTasks` と `selected` から見出しチェックの状態を導出し、
  表示行だけを選択・解除する処理を追加する
- [X] T017 [US2] `src/web/board/TaskList.tsx` に、見出しチェックの参照を受けて `indeterminate` を描画ごとに同期し、
  行の選択欄と見出しのアクセシブルな名前を整える
- [X] T018 [US2] `src/web/board/BoardPage.tsx` から「見えている課題をすべて選ぶ」ボタンを削除し、
  選択したリンクのコピー操作を見出しチェックと同じ選択集合で動かす

**Checkpoint**: 見出しのチェックで見えている行だけを選択でき、既存のまとめコピーが同じ選択集合を使う。

## Phase 5: User Story 3 - 選んだ課題をブラウザーで開く (Priority: P1)

**Goal**: 選択した元のページを最大10件まで新しいタブで開き、対象外と失敗の件数を知らせる。

**Independent Test**: `switch-task-view/open-selected-tasks-in-browser` の作り物の一覧で、`openUrl` の有無、10件上限、
`window.open` の拒否件数、選択維持を確認する。

### Tests for User Story 3

- [X] T019 [P] [US3] `test/unit/web/board/board-page.test.tsx` に、表示順の対象選択、`openUrl` なしのスキップ、
  10件上限、`window.open` 後の `opener = null`、戻り値 `null` の拒否件数、ポップアップ許可の案内通知を追加する
- [X] T020 [P] [US3] `test/e2e-web/switch-task-view/open-selected-tasks-in-browser.spec.ts` に、
  `switch-task-view/open-selected-tasks-in-browser` の新しいタブ、上限、対象外件数、ブラウザー拒否、
  ポップアップ許可の案内通知を追加する

### Implementation for User Story 3

- [X] T021 [US3] `src/web/board/BoardPage.tsx` に「選んだ課題をブラウザで開く」操作を追加し、
  見えている選択行の `openUrl` だけを一覧順に最大10件まで `window.open` する
- [X] T022 [US3] `src/web/board/BoardPage.tsx` に、開けた件数、`openUrl` なし、上限超過、ブラウザー拒否の件数を、
  選択を変えず `role="status"` で通知する処理を追加する。拒否があれば、このサイトのポップアップを許可すると
  次からまとめて開けることも同じ通知で案内する
- [X] T023 [US3] `src/web/styles.css` に、ブラウザーで開く操作と通知の配置を追加し、無効状態とキーボードフォーカスを既存の操作と揃える

**Checkpoint**: 選択した課題を安全なURLだけで開き、上限とブラウザーの拒否を利用者へ伝えられる。

## Phase 6: User Story 4 - 絞り込み後の選択を安全に扱う (Priority: P2)

**Goal**: 絞り込みで見えなくなった課題を、コピーやブラウザーで開く対象から外す。

**Independent Test**: `copy-task-links/drop-hidden-selection` の作り物の一覧で、検索、サービス、札、日付の変更後に、
非表示行の選択が外れ、まとめ操作に含まれないことを確認する。

### Tests for User Story 4

- [X] T024 [P] [US4] `test/unit/web/board/board-page.test.tsx` に、検索、サービス、札、日付の変更で見えなくなった行の選択が外れ、
  コピーとブラウザーで開く対象から除かれることを追加する
- [X] T025 [P] [US4] `test/e2e-web/view-project-tasks/drop-hidden-selection.spec.ts` に、
  `copy-task-links/drop-hidden-selection` の選択解除とまとめ操作の対象確認を追加する

### Implementation for User Story 4

- [X] T026 [US4] `src/web/board/BoardPage.tsx` の既存の表示キー同期を、コピーとブラウザーで開く両方の対象へ適用し、
  絞り込みで消えたIDを必ず選択から外す
- [X] T027 [US4] `src/web/board/TaskList.tsx` の関係表示を現在表示中のタスクだけで導出し、
  サービス、検索、札、日付で隠れた相手を関係欄から外す

**Checkpoint**: 見えていない課題と関係相手が、まとめ操作と一覧の関係表示へ混入しない。

## Phase 7: Polish と品質ゲート

- [X] T028 [P] `test/e2e-web/screenshots/screens.spec.ts` に、変更後の一覧を明るいテーマと暗いテーマで撮るケースを追加する
- [X] T029 `docs/品質.md` のシナリオ対応に従い、追加E2Eの名前が製品記述のシナリオIDと一致することを確認する
- [X] T030 `specs/021-list-view/spec.md`、`plan.md`、`tasks.md`、設計PRの変更案、コードの要件対応を
  `/speckit.analyze` の形式で再確認し、CriticalとHighの指摘を解消する
- [X] T031 `specs/021-list-view/quickstart.md` の操作を実装後に実行し、format、lint、typecheck、coverage、mutation、
  build、E2E、Markdown、gitleaks、SCA、SASTの既存品質ゲートを弱めずに通す
- [X] T032 `.agents/tasks/web-task-board/feature-pr-list-view.md` に、変更理由、設計PRへの依存、
  シナリオ対応、スクリーンショットの貼り付け欄を日本語で記録する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001、FR-002 コピー列削除と1件コピー | T006〜T013 |
| FR-003、FR-004 見出しチェックと表示行だけの選択 | T005、T014〜T018 |
| FR-005 既存のまとめコピーを残す | T018、T024、T026 |
| FR-006、FR-007、FR-008、FR-009 ブラウザーで開く、上限、通知、選択維持 | T005、T019〜T023 |
| FR-010 見えない選択を外す | T005、T024〜T027 |
| FR-011、FR-012 課題を親、PR/MRを子とする表示 | T003、T004、T007〜T013、T033、T035、T037 |
| FR-013 管理ツールへ通信しない | T008、T015、T020、T025、T031、T037 |
| FR-014 文字表示、キーボード、読み上げ | T006、T007、T014、T017、T019、T023、T035、T039 |
| FR-015 親子関係を対象外にする | T001、T030、T033 |
| FR-016 列見出しの並び替えと平らな表示条件 | T034、T036、T038、T039 |
| SC-001、SC-002、SC-003、SC-004 列、コピー、選択、ブラウザーで開く | T008、T015、T020、T028、T031 |
| SC-005、SC-006、SC-007、SC-008 関係、非表示選択、通信なし、アクセシビリティ | T008、T015、T020、T025、T028、T031、T035 |
| SC-009 列見出しの並び替え | T034、T036、T038、T040 |

## Dependencies & Execution Order

- T001の設計PR承認・マージが、実装作業の開始条件である。T002〜T006の検査準備は設計承認後に実施する。
- T003とT004は同じ純粋な関係仕様を別の検査層で確認し、T009より先に赤を確かめる。
- US1とUS2は `TaskList.tsx` と `BoardPage.tsx` を共有するため、US1の関係表示と列変更を先に行い、US2の見出し操作を続ける。
- US3はUS2の選択集合を使うためUS2のあとに行う。US4は既存の絞り込み同期との統合を最後に行う。
- T028〜T032とT033〜T040は全ユーザーストーリーの実装後に行う。人の承認による設計変更は、親行と列見出しを既存実装へ統合してから品質ゲートを再実行する。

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

## Phase 8: 人の承認による設計変更 (2026-12-28)

- [X] T033 [P] `src/core/list-tree.ts` と `test/property/list-tree.property.test.ts` に、課題を親行、PR/MRを子行、
  見えない親と未接続PR/MRのトップレベル化、複数親への重複表示、平らな表示、深さを追加する
- [X] T034 [P] `src/core/list-sort.ts`、`test/unit/core/list-sort.test.ts`、`test/property/list-sort.property.test.ts` に、
  種類、タスク、取得元、状態、担当、開始日、期限の比較、空欄、既定順、昇順・降順・既定順の循環を追加する
- [X] T035 [US1] `src/web/board/TaskList.tsx` と `src/web/styles.css` を親行・子行の構造へ更新し、
  子行自身のアイコン、題名、札、状態、担当、日付、選択欄、コピーアイコン、`aria-level`、コメント由来表示を出す
- [X] T036 [US2] `src/web/board/BoardPage.tsx` と `src/web/board/PullTags.tsx` から上部の並び選択をなくし、
  列見出しのボタンと `aria-sort` の状態を一覧へ渡す。PR/MR札絞り込み中と`pulls=only`は平らに表示する
- [X] T037 [US1] `test/e2e-web/switch-task-view/see-pull-requests-under-their-tasks.spec.ts` を、
  Backlogの課題キーからGitHub PR本文、GitLab MR説明、GitLab MRコメントへつながる子行とガント枝を確かめる内容へ更新する
- [X] T038 [US3] `test/e2e-web/switch-task-view/filter-and-sort-by-pull-request-states.spec.ts` と
  `test/e2e-web/switch-task-view/sort-list-by-column.spec.ts` に、状態見出しと列見出しの並び替えを追加する
- [X] T039 [P] `test/unit/web/board/task-list.test.tsx`、`test/unit/web/board/pull-tags.test.tsx`、
  `test/unit/web/board/board-page.test.tsx` を新しい子行と見出しボタンの契約へ更新する
- [X] T040 [P] `test/e2e-web/screenshots/screens.spec.ts` の作り物データをBacklog課題とGitHub PRの子行へ更新し、
  一覧とガントのスクリーンショットを撮り直す

**Checkpoint**: 承認済み設計の親子行と列見出しの並び替えが、ユニット、プロパティ、E2E、スクリーンショットで確認できる。

## Analyze (2026-12-28)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | Issue #120の本文には親子関係も含まれていたが、Issue #104が親子関係のデータと表示を担当するため、範囲が衝突しうる | specのClarifications Q4、FR-015、Edge Cases、planのDesign Feedbackで親子関係を明示的に対象外にした |
| Medium | ポップアップ制限時の扱いが未決定だった | specのClarifications Q2で上限10件、上限超過とブラウザー拒否の件数通知を決め、FR-008〜FR-009とT019〜T022へ反映した |
| Medium | 既存の `links` はガント用として定義され、一覧での親子行契約がなかった | 人の承認で、課題を親、PR/MRを子とする`list-tree.ts`へ分離し、data-model、contract、T033〜T037で定義した |
| Medium | 列並びと札絞り込み時の平らな表示が未決定だった | 人の承認で、`list-sort.ts`の列比較、見出し循環、子行ID順、札絞り込み・`pulls=only`の平坦化を決め、T034〜T038へ反映した |
| Low | 既存の製品シナリオ `copy-task-links/select-all-visible` は上部ボタンを前提にしていた | 設計変更後も見出しチェックと途中状態へ更新した。シナリオIDは維持した |
| Medium | 設計変更の承認後に、既存実装の相手題名表示が新しい親子行仕様と食い違った | `TaskList`の相手題名表示を削除し、子行自身の情報と選択・コピー操作へ置き換えた |

CriticalとHighの指摘はない。FR-001〜FR-016、SC-001〜SC-009は要件と作業の対応表に入り、親子関係と設計変更を承認済みの範囲で実装した。

## Analyze (実装後、2026-12-28)

| 確認項目 | 結果 | 根拠 |
| --- | --- | --- |
| 要件と実装 | 合格 | FR-001〜FR-016を一覧列、親子行、列見出しの並び、選択、関係表示、ブラウザーで開く処理、通知で実装した |
| タスクとテスト | 合格 | T002〜T040を実施し、純粋な木・比較関数のユニット・プロパティ、既存E2E更新、新規クロスサービスE2E、スクリーンショットを追加した |
| 製品の記述との整合 | 合格 | 承認済みの`design/list-view`の親子行・列見出し仕様を参照し、製品文書はfeature branchへコピーしていない |
| セキュリティ | 合格 | 検査済み`openUrl`だけを使い、子行の題名は文字として描画し、ポップアップは`opener = null`で元ページを参照できないようにした |
| アクセシビリティ | 合格 | 見出しチェック、子行の`aria-level`、列見出しの`aria-sort`、キーボード操作、コピーと通知の名前を付けた |
| 品質ゲート | 合格 | format:check、lint、check:read-only、typecheck、test:coverage(1,272件)、build、markdownlint、E2E(76件)、screenshotsを実行した。クロスサービス関係を含むE2Eが成功した |

CriticalとHighの指摘はない。親子関係はIssue #104の対象として実装していない。

## Notes

- `[P]` は別ファイルで依存がなく、並列に進められる作業を示す。
- Spec Kitの実装まで完了した。push、PR作成、Issue編集は実施しない。
