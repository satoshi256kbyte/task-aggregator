---

description: "課題の親子関係の設計・実装タスク"
---

# Tasks: 課題の親子関係

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、[quickstart.md](quickstart.md)

**Tests**: 外部サービスの正規化、キャッシュ統合、親子木、循環、集計はVitestとfast-checkで確認する。画面の親子表示、子課題の非表示、更新経路はPlaywright E2Eで確認する。各テストは実装前に失敗することを確かめる。

**Gate**: `design/parent-child`の製品記述・外部API・データ構造・画面構成が人に承認され、設計PRがマージされるまで、実装タスクを開始しない。

## Phase 1: Setup

- [x] T001(設計PRは人が承認済み、マージ前。設計のコミットを機能のブランチへ取り込んだ) `plan.md`のDesign Feedback全行について、設計PRの承認・マージ状態を確認する。未承認ならT002以降を開始しない
- [x] T002 [P] `specs/024-parent-child/research.md`のBacklog、GitHub、GitLabの調査結果と公式リンクを実装方針へ反映する
- [x] T003 [P] `specs/024-parent-child/data-model.md`の`Task.parentId`、`tasks.parent_id`、表示木、集計対象を実装対象ファイルと照合する
- [x] T004 [P] `specs/024-parent-child/quickstart.md`の偽サービス、親子木、子課題非表示、追加通信なしのシナリオをE2E入力へ分解する

**Checkpoint**: 設計PRが承認・マージされ、実装対象と検証シナリオが確定している。

## Phase 2: Foundational - 親IDとキャッシュ

- [x] T005 [P] `test/unit/backlog-csv.test.ts`に、`親課題`列、`親課題キー`列、親列なし、空値、別プロジェクト、未知キーを確認するテストを追加し、実装前に失敗を確認する
- [x] T006 [P] `test/unit/backlog-csv-adapter.test.ts`に、親列を含むCSV取得結果へ同じ取得元の`parentId`が入ることを確認するテストを追加し、実装前に失敗を確認する
- [x] T007 [P] `test/unit/db/cache.test.ts`に、`parent_id`の保存・読み取り・不正な親IDの扱いを確認するテストを追加し、実装前に失敗を確認する
- [x] T008 [P] `test/unit/db/migrate.test.ts`に、`0005_cache_parent.sql`で親列を追加し、設定を残したままキャッシュ再構築の通知対象になることを確認するテストを追加し、実装前に失敗を確認する
- [x] T008a [P] `test/unit/adapters/backlog.test.ts`に、`parentIssueId`が同じ取得元の`parentId`になること、`null`は親なしになることを確認するテストを追加し、実装前に失敗を確認する
- [x] T009 `src/core/types.ts`に`Task.parentId`を追加し、キャッシュ版を更新する。Backlog、GitHub、GitLabの既存タスク生成が親なしで型を満たす形を整える
- [x] T010 `src/adapters/backlog.ts`に`parentIssueId`から同じBacklog取得元の`parentId`を作る処理を追加する。親課題の詳細取得は追加しない
- [x] T011 `src/core/backlog-csv.ts`と`src/adapters/backlog-csv.ts`に、任意の`親課題`または`親課題キー`を索引へ解決する処理を追加する。列がないCSVは親なしで成功させる
- [x] T012 `src/db/migrations/0005_cache_parent.sql`に`tasks.parent_id`を含むキャッシュ再構築SQLを追加し、`src/db/migrate.ts`の再構築通知対象へ登録する
- [x] T013 `src/db/cache-write.ts`と`src/db/cache-read.ts`で`parent_id`を保存・読み取りし、同じ取得元の課題IDであることを読み取り時に確認する

**Checkpoint**: Backlog API、Backlog CSV、既存の親なしタスクが共通TaskとSQLiteへ安全に入る。

## Phase 3: User Story 3 - 更新で親子関係を控えに反映する (Priority: P1)

**Goal**: 更新または全部取り直しのときだけ、利用可能な親子関係を取得して控えへ反映する。

**Independent Test**: Backlog API、Backlog CSV、GitHubの偽の返事を更新し、親IDがキャッシュへ保存されること、GitLabの対象外関係が保存されないことを確認する。

### Tests for User Story 3

- [x] T014 [P] [US3] `test/unit/adapters/github.test.ts`に、課題の応答の`parent_issue_url`から同じリポジトリの親IDを作ること、`null`、別リポジトリ、形が読めないURLは親なしになること、親のために追加の呼び出しをしないことを確認するテストを追加し、実装前に失敗を確認する
- [x] T015 [P] [US3] `test/unit/refresh.test.ts`に、差分更新で取得した課題の親IDを保存し、課題の取得が失敗したときに前回の親IDを含む控えを残すテストを追加し、実装前に失敗を確認する
- [x] T016 [P] [US3] `test/unit/refetch.test.ts`に、全部取り直しで親IDを保存し、途中停止と再開で親IDを失わないテストを追加し、実装前に失敗を確認する
- [x] T017 [P] [US3] `test/unit/adapters/gitlab.test.ts`に、エピック、タスク、`relates_to`、`blocks`、`is_blocked_by`を親子として保存しないことを確認するテストを追加し、実装前に失敗を確認する
- [x] T018 [US3] `test/property/cache-store.property.test.ts`に、親IDの保存・読み取りで同じ取得元の値が保たれ、外部サービスの本文やトークンが保存されないプロパティを追加する

### Implementation for User Story 3

- [x] T019 [US3] `src/adapters/github.ts`に、課題の応答の`parent_issue_url`から同じリポジトリの`parentId`を作る処理を追加する。親や子を取る追加の呼び出しは足さない。実装の最初に、実物の応答に値が入ることを確かめる
- [x] T021 [US3] `src/server/sync/refresh.ts`に、差分更新で親IDを統合する。課題の取得が失敗した取得元は、既存の仕組みで前回の控えのまま残ることを確認する
- [x] T022 [US3] `src/server/sync/refetch.ts`に、全部取り直しで親IDを統合し、途中再開と既存の取得上限を維持する処理を追加する
- [x] T023 [US3] `src/adapters/gitlab.ts`に、GitLabの既存課題・MR取得を維持し、親子関係の追加APIを呼ばない境界を実装する
- [x] T024 [US3] `test/unit/merge.test.ts`に、親IDの差分統合・全件統合での置き換えと、未取得課題の前回親IDの保持を確認するテストを追加して失敗を確認し、`src/core/merge.ts`を実装する。同じ課題が複数の取得元から来る既存の統合で、GitHubはリポジトリ側の親IDを使う(Projectsだけの課題は親なし)ことも確認する

**Checkpoint**: 更新・全部取り直しのときだけ親子関係が変わり、画面表示では外部通信が発生しない。

## Phase 4: User Story 1 - 親課題と子課題を木で見る (Priority: P1)

**Goal**: 一覧とガントで、親課題、子課題、直接つながったPR/MRを同じ最大3階層の木で表示する。

**Independent Test**: 親課題、子課題、PR/MR、親不在、循環を含む保存済みタスクを一覧とガントで表示し、行順・深さ・全件表示を確認する。

### Tests for User Story 1

- [x] T025 [P] [US1] `test/unit/core/list-tree.test.ts`に、親課題・子課題・PR/MRの最大3階層、親不在の最上位化、同じPR/MRの複数課題表示を確認するテストを追加し、実装前に失敗を確認する
- [x] T026 [P] [US1] `test/unit/core/list-sort.test.ts`に、最上位と同じ親の子課題への列並びとPR/MRのID順のテストを追加し、`test/property/list-tree.property.test.ts`に、入力順に左右されない並び、循環で無限に展開しないこと、課題を失わないことのプロパティを追加する
- [x] T027 [P] [US1] `test/unit/branches.test.ts`に、親課題と子課題のガント行、課題ごとのPR/MR枝、深さ上限を確認するテストを追加し、実装前に失敗を確認する
- [x] T028 [P] [US1] `test/unit/view-state.test.ts`に、親IDを含むTaskがTaskViewとBoardStateへ渡ること、既存リンクが維持されることを確認するテストを追加する。`test/unit/web/board/task-list.test.tsx`と`test/unit/web/board/gantt-view.test.tsx`に、親子行の`aria-level`と枝の並びのテストを追加し、実装前に失敗を確認する
- [x] T029 [US1] `test/e2e-web/parent-child/see-issue-tree.spec.ts`に、作り物のBacklog、GitHub、GitLabタスクで一覧とガントの木、`aria-level`、追加通信なしを確認するシナリオを追加する

### Implementation for User Story 1

- [x] T030 [US1] `src/core/list-tree.ts`に、`parentId`と既存リンクから循環を検出し、親課題・子課題・PR/MRの最大3階層を導出する純粋な関数を追加する
- [x] T031 [US1] `src/core/branches.ts`に、一覧と同じ親子順で課題行とPR/MR枝を作る処理を追加し、未完了PR/MRのガント表示条件を維持する
- [x] T032 [US1] `src/core/list-sort.ts`に、最上位と同じ親の子課題へ列並びを適用し、PR/MRをID順にする比較処理を追加する
- [x] T033 [US1] `src/core/view-state.ts`と`src/core/messages.ts`に、保存済み親IDを画面状態へ渡す経路を追加する。URLや本文は画面へ渡さない
- [x] T034 [US1] `src/web/board/TaskList.tsx`に、親課題・子課題・PR/MRを最大3階層で描画し、各行へ`aria-level`とキーボード操作可能な既存の選択欄を付ける
- [x] T035 [US1] `src/web/board/GanttView.tsx`に、一覧と同じ課題木、親課題・子課題の棒、課題ごとのPR/MR枝を描画し、イナズマ線の行位置を維持する
- [x] T036 [US1] `src/web/styles.css`に、親子の字下げ、階層マーク、ガント行の高さ、明暗テーマの見た目を追加する

**Checkpoint**: 一覧とガントが同じ親子木を使い、親不在・循環・深さ上限でも課題を隠さない。

## Phase 5: User Story 2 - 子課題を隠して親課題単位で見る (Priority: P1)

**Goal**: 子課題表示を画面内だけで切り替え、親課題単位の確認と既存のPR/MR確認を両立する。

**Independent Test**: 「子課題を隠す」をオン・オフし、子課題とその枝だけが隠れ、直接つながったPR/MRと集計が維持されることを確認する。

### Tests for User Story 2

- [x] T037 [P] [US2] `test/unit/core/list-tree.test.ts`に、`hideChildren`で子課題とその下のPR/MRを隠し、親課題の直接PR/MRと、親が見えないため最上位に出ている子課題を残すテストを追加する
- [x] T038 [P] [US2] `test/unit/burndown.test.ts`に、親課題と子課題を含む場合も`issue`全件を数え、表示木の深さや非表示状態で件数が変わらないテストを追加する
- [x] T039 [P] [US2] `test/unit/core/progress-gauge.test.ts`に、親子関係を含む入力で全体・分類別の総件数が既存契約どおりになるテストを追加する
- [x] T040 [US2] `test/unit/web/board/board-page.test.tsx`に、スイッチの初期オフと切り替えのテストを追加し、`test/e2e-web/parent-child/hide-children.spec.ts`に、スイッチのアクセシブルな名前、一覧・ガントの表示、親の直接PR/MR、集計、追加通信なしを確認するシナリオを追加する

### Implementation for User Story 2

- [x] T041 [US2] `src/web/board/BoardPage.tsx`に、ページを開くとオフへ戻る`hideChildren`状態と、「子課題を隠す」スイッチを追加し、一覧・ガントへ同じ値を渡す
- [x] T042 [US2] `src/core/list-tree.ts`と`src/core/branches.ts`に、`hideChildren`を表示だけへ適用し、集計入力を変更しない経路を追加する
- [x] T043 [US2] `src/web/board/TaskList.tsx`と`src/web/board/GanttView.tsx`に、スイッチ状態で子課題と子課題のPR/MR枝だけを隠す描画を追加する
- [x] T044 [US2] `src/web/styles.css`に、スイッチのフォーカス表示と明暗テーマで読める階層表示を追加する

**Checkpoint**: 子課題を隠しても外部通信、キャッシュ、集計、直接PR/MRの表示は変わらない。

## Phase 6: User Story 4 - 不完全な関係を安全に表示する (Priority: P2)

**Goal**: 親の欠損、範囲外、循環、深さ超過を課題を失わず決定的に扱う。

**Independent Test**: 不完全な親子データを渡し、全課題が最上位または最大3階層の表示木に現れ、毎回同じ順になることを確認する。

### Tests for User Story 4

- [x] T045 [P] [US4] `test/unit/core/list-tree.test.ts`に、検索・サービス絞り込み後の親不在、欠損親、循環、深さ超過(孫にあたる課題は最上位)を確認するテストを追加する
- [x] T046 [P] [US4] `test/property/list-tree.property.test.ts`に、任意の親IDグラフで表示が有限、同じ入力が同じ木、課題のIDが表示木から失われないことを追加する
- [x] T047 [US4] `test/e2e-web/parent-child/see-issue-tree.spec.ts`に、親不在と循環の画面表示、通知なしで課題が残ることを追加する

### Implementation for User Story 4

- [x] T048 [US4] `src/core/list-tree.ts`に、表示範囲内の親だけを採用し、循環をID順で切断し、深さ3を超える関係を展開しない防御処理を実装する
- [x] T049 [US4] `src/core/branches.ts`に、親子木の不完全入力でガントの行数、今日の縦線、イナズマ線の座標が壊れない処理を実装する
- [x] T050 [US4] `src/core/list-sort.ts`に、親子を平らにせず、親と兄弟の順序を安定化する比較処理を実装する

**Checkpoint**: 親子データの不完全さが、表示の無限ループ、課題の消失、順序の揺れを起こさない。

## Phase 7: Polish & Cross-Cutting Concerns

- [x] T051 [P] `test/e2e-web/parent-child/refresh-relations.spec.ts`に、更新ボタンでだけ親子関係が変わり、起動・画面操作では外部APIを呼ばないシナリオを追加する
- [x] T052 [P] `test/e2e-web/screenshots/screens.spec.ts`に、親子課題の一覧とガントを明るいテーマ・暗いテーマで追加する
- [x] T053 `src/core/messages.ts`、`src/web/board/TaskList.tsx`、`src/web/board/GanttView.tsx`を確認し、課題名、親ID、通知がHTMLとして解釈されず、`aria-level`とキーボード操作が維持されることを確認する
- [x] T054 `specs/024-parent-child/quickstart.md`の全手順を実装後の作業ツリーで実行し、期待結果と実測結果を記録する
- [x] T055 `specs/024-parent-child/spec.md`、`specs/024-parent-child/plan.md`、`specs/024-parent-child/tasks.md`の要件と作業対応を再確認し、`/speckit.analyze`のCritical/Highを解消する。設計PRが未承認なら実装を停止する
- [ ] T056(`test:mutation`、SCA、SASTは未実行。ほかのゲートは「実装の結果」の表) 品質ゲート`format:check`、`lint`、`typecheck`、`test:coverage`、`test:mutation`、`build`、`test:e2e`、変更Markdownのmarkdownlint、SCA、SASTを実行する。既存の検査を弱めない

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 Backlog APIのparentIssueId | T008a、T010、T015、T021、T024 |
| FR-002 Backlog CSVの親列 | T005、T006、T011、T015 |
| FR-003 GitHub親課題 | T014、T019、T021、T022 |
| FR-004 GitLab対象外 | T017、T023 |
| FR-005 同じサービス・取得元限定 | T014、T019、T030、T048 |
| FR-006 parent_idとマイグレーション | T007、T008、T012、T013 |
| FR-007 最大3階層の一覧・ガント | T025〜T036 |
| FR-008 親不在の最上位化 | T025、T026、T045、T048 |
| FR-009 循環の決定的処理 | T026、T045、T046、T048 |
| FR-010 子課題を隠す(親が見えない最上位の子課題は隠さない) | T037〜T044 |
| FR-011 表示操作の追加通信なし | T029、T040、T041、T051 |
| FR-012 親子順とPR/MR順 | T026、T032、T050 |
| FR-013 issue全件集計 | T038、T039、T042 |
| FR-014 課題の取得失敗時の前回キャッシュ | T015、T016、T021、T022 |
| FR-015 更新時だけ親子関係を取る | T014、T015、T016、T019、T021、T022、T051 |
| FR-016 保存データの境界 | T018、T033、T053 |

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 Setup**: 設計PRの承認・マージが完了するまで停止する。
- **Phase 2 Foundational**: Phase 1後。Task、CSV、SQLiteの親ID形を先に確定する。
- **Phase 3 US3**: Phase 2後。更新・全部取り直しの親IDの取得を先に完成させる。
- **Phase 4 US1**: Phase 3後。保存済み親IDと既存リンクから共通表示木を作る。
- **Phase 5 US2**: Phase 4後。共通表示木へ画面内の非表示状態を加える。
- **Phase 6 US4**: Phase 4後に並行可能。木の防御処理を追加し、US2の表示状態と結合する。
- **Phase 7 Polish**: US1〜US4後。

### User Story Dependencies

- **US3 (P1)**: Foundational完了後。US1の表示入力を提供する。
- **US1 (P1)**: US3完了後。更新済み親IDから表示木を作る。
- **US2 (P1)**: US1完了後。US1の木と既存の集計へ非表示状態を適用する。
- **US4 (P2)**: US1完了後。US1の木構築を防御し、US2と結合する。

### Parallel Opportunities

- Phase 2のT005〜T008は、別テストファイルなので並行できる。
- Phase 3のT014〜T018は、別テストファイルなので並行できる。
- Phase 4のT025〜T029は、テスト対象が分かれている部分を並行できる。
- Phase 6のT045〜T047は、別の検証層なので並行できる。
- Phase 7のT051〜T053は、別の検証・画面ファイルを扱うので並行できる。

## Implementation Strategy

### MVP First (US3とUS1)

1. 設計PRを承認・マージする。
2. Phase 2で親IDの正規化とキャッシュを完成させる。
3. US3でBacklog、GitHub、GitLabの取得境界を完成させる。
4. US1で保存済み親子関係を一覧とガントに表示する。
5. US3とUS1の独立テストを実行し、親子の取得と表示を確認する。

### Incremental Delivery

1. US3で取得・保存を確認する。
2. US1で親子木を表示する。
3. US2で親課題単位の表示へ切り替える。
4. US4で欠損・循環・深さ上限を確定する。
5. PolishでE2E、スクリーンショット、品質ゲートを実行する。

## 実装停止条件

設計PRの承認・マージ前は、T001以外の実装・テスト変更を開始しない。

## 実装の結果

| 項目 | 内容 |
| --- | --- |
| T018 | 保存の性質は`test/property/cache-store.property.test.ts`に追加した |
| T020 | 欠番。タスク一覧にない |
| T023 | GitLabのアダプターは変えていない。親子関係を持たないことは`gitlab.test.ts`で確かめた |
| T026、T032、T050 | 並べ替えは、並べ替え済みの入力の順を木が保つ作りにしたため`list-sort.ts`は変えていない。確かめるテストは`list-tree.test.ts` |
| T052 | スクリーンショットは、ほかの機能との衝突を避けるため`screens.spec.ts`でなく`parent-child.spec.ts`に分けた |
| T033 | `TaskView`は`Task`から作る型なので`parentId`を渡した。`messages.ts`は変えていない |
| T009 | 控えの版(`CacheFile.version`)は保存されないメモリ上の値で、控えの作り直しはマイグレーション0005が担うため、版は変えていない |

## 設計との差(実装中に分かったこと)

| 内容 | 扱い |
| --- | --- |
| BacklogのAPIは`parentIssueId`を課題キーでなく数のidで返す | 今回の取得で読んだ課題のidから課題キーへ解決する。今回の取得に親がいない課題は`unresolvedParents`で印を付け、差分・全部取り直しの統合で前回の親を残す。全部取り直しが複数回に分かれ、親が別の回にあるときは、親を決められない(`docs/外部API.md`への追記を設計PRで直す必要がある) |
| MCPの課題に`parentId`を出さない | `docs/MCP.md`の約束にないため`McpTask`から外した |
| 同じ課題がリポジトリとProjectsから来たとき | 親IDは、新しい方が親なしでも、持っている方を使う |
| 親の並び | 親課題の直接のPR/MRを、子課題より先に並べる |

## analyze相当の整合確認(実装後)

| 確認 | 結果 |
| --- | --- |
| FR-001〜FR-016の作業対応表 | 表の作業はすべて完了。FR-004はテストで確認、FR-001はBacklogのid解決を上の表のとおり補った |
| 製品の記述のシナリオid | `parent-child/see-issue-tree`、`hide-children`、`refresh-relations`、`switch-task-view/see-parent-child-issues`のE2Eがある |
| 憲法 | I(IDだけ保存)、II(取得だけ)、III(更新時だけ取得。E2Eで通信数を確認)、IV、VIに反しない |
| Critical / High | なし。上の「設計との差」は設計PRでの`docs/外部API.md`追記が必要(Medium) |
