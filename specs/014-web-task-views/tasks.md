# Tasks: Web の課題の画面の見せ方の切り替え(web-task-views)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/http.md](contracts/http.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。
core はユニットとプロパティ、アダプターは MSW、DB は実 SQLite、画面は jsdom。17シナリオは Playwright の E2E を1つずつ。名前はシナリオの id。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #92 が plan.md の Design Feedback の1行を引き受け、マージ済み。実装中に `docs/` と constitution は書き換えない。
食い違いを見つけたら止めて人に聞く。製品のコードに、テストのための分岐は入れない。拡張機能のビルドとテストは壊さない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [ ] T001 最新の main に追いついたこのブランチで、`pnpm install --frozen-lockfile`、`pnpm run typecheck`、`pnpm run test` が通ることを確かめる

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [x] T002 [P] `Task` に `tags` と `milestones` を足すテストを、`test/unit/core/`(そろえ方: 空を捨てる、重なりを1つ、50件と20件、1件100文字)と、
  3つのアダプターと Backlog の CSV のテストに足す(docs/外部API.md の項目。research R3)。赤を確認する
- [x] T003 `src/core/types.ts`、`normalize.ts`、`backlog-csv.ts`、`src/adapters/` を直す(T002 を通す)。GitHub Projects の query に
  `labels(first: 50)` と `milestone { title }` を足す。拡張機能の `cache.json` は、ない項目を空の配列として読む。拡張機能のビルドとテストが通ること
- [x] T004 [P] ユニットテスト `test/unit/db/cache.test.ts` に、`tags` と `milestones` の保存と読み戻し(マイルストーンは並びのまま)を足す。
  `test/unit/db/migrate.test.ts` に、`0003` で控えが空になり設定は残ること、控えを作り直した版を `migrate` が返すことを足す。赤を確認する
- [x] T005 `src/db/migrations/0003_cache_tags.sql`、`migrate.ts`、`cache-read.ts`、
  `cache-write.ts` を直す(T004 を通す。data-model.md)
- [x] T006 [P] ユニットテスト `test/unit/server/board.test.ts` と `main.test.ts` に、`cacheRebuilt` を足す(0003 を当てた起動だけ真。設計 PR #92)。
  範囲のある state のタスクに `tags` と `milestones` が入ること。赤を確認する
- [x] T007 `src/core/messages.ts`、`src/core/view-state.ts`、`src/server/board.ts`、`src/server/main.ts` を直す(T006 を通す)
- [x] T008 [P] ユニットテストとプロパティテストで、範囲を渡した棒の位置(範囲の外は端で切る、範囲の外だけの棒は出さない)を確かめる。
  `src/core/gantt.ts` に関数を足して通す(research R1)
- [x] T009 [P] ユニットテストとプロパティテストで、`src/core/search.ts` の候補(種類ごとに件数の多い順、同じなら辞書順に10件、大文字と小文字を区別しない、
  重なりを除く)と当てはまり(違う種類はすべて、同じ種類はどれか)を確かめて作る(research R4)
- [x] T029 画面の CSS(`src/web/styles.css`)を足し、`main.tsx` から読む。色は CSS 変数にし、`prefers-color-scheme` で明るいテーマと暗いテーマを切り替える。
  サービスの色と札の色だけは固定にする(docs/画面構成.md「色」)。いまの Web の画面には CSS がなく、ガントの棒とイナズマ線を描く前に要る
- [x] T010 `src/web/board/ViewSwitch.tsx` を書き、課題の画面の既定をガントにする。一覧の行を読む 013 の E2E と jsdom のテストを、
  一覧へ切り替えてから読むように直す(research R5)。`test:e2e:web` が通ること

**Checkpoint**: タグとマイルストーン、控えの作り直し、範囲の棒、検索の決め方、見せ方の切り替えの枠ができた。

---

## Phase 3: User Story 1 - ガントチャートで期限の重なりを見る(Priority: P1)🎯 MVP

- [x] T011 [P] [US1] jsdom のテスト `test/unit/web/board/gantt-view.test.tsx`。棒、期限だけの棒、枝の行(字下げ、`id` の昇順、複数の課題の下)、
  「ほかの PR と MR は一覧に出ています(n件)」、今日の縦線、イナズマ線の点と「遅れ n 日」、線の切り替え(ガントのときだけ)、
  横軸が日付の範囲であること。赤を確認する
- [x] T012 [US1] `src/web/board/GanttView.tsx` を書く(T011 を通す)。既存の `ganttEntries`、`lightning`、T008 の関数を使う
- [x] T013 [P] [US1] E2E `test/e2e-web/switch-task-view/` に4つ(`switch-between-gantt-and-list`、
  `see-pull-requests-under-their-tasks`、
  `list-pull-requests-only`、
  `see-delays-with-lightning-line`)。013 の `filter-tasks/filter-by-date-range` と `move-date-range` に、ガントの横軸の確かめを足す

---

## Phase 4: User Story 2 - PR と MR の状態を札で見て、絞り、並べる(Priority: P1)

- [x] T014 [P] [US2] jsdom のテスト。一覧の行の札(下書き、承認、CI、競合、不明、マージ済みと閉じたものには出さない、折り返す)、
  枝の行の札(2つまでと「+n」、`title` と `aria-label` に全部)、札の種類のボタン(数、`aria-pressed`、0件も選べる)、札の順の並び。赤を確認する
- [x] T015 [US2] `src/web/board/PullTags.tsx` を書き、一覧とガントに置く。一覧に札で絞る操作と並びを足す(T014 を通す)。
  札の色は `src/core/contrast.ts` の色を使う
- [x] T016 [P] [US2] E2E 2つ(`see-pull-request-states-at-a-glance`、`filter-and-sort-by-pull-request-states`)

---

## Phase 5: User Story 3 - サービスを隠す(Priority: P2)

- [x] T017 [US3] サービスの印を、ガントとバーンダウンにも効かせる。ガントの「ほかの PR と MR」の件数も、見えているサービスの分だけにする。jsdom のテストを先に書く
- [x] T018 [P] [US3] E2E `switch-task-view/hide-a-service`

---

## Phase 6: User Story 4 - バーンダウンチャート(Priority: P2)

- [x] T019 [P] [US4] jsdom のテスト。実線と理想の線、凡例の文字、完了日をみなした課題の件数、期間が決まらないときの理由、日付の範囲で変わらないこと。赤を確認する
- [x] T020 [US4] `src/web/board/BurndownView.tsx` を書く(T019 を通す)。既存の `computeBurndown` を使う
- [x] T021 [P] [US4] E2E `switch-task-view/see-burndown-chart`

---

## Phase 7: User Story 5 - 検索ボックス(Priority: P1)

- [x] T022 [P] [US5] jsdom のテスト `test/unit/web/board/search-box.test.tsx`。`role="combobox"` と `role="listbox"`、
  矢印キーと Enter、候補がないときの Enter、
  札の外すボタンの読み上げの名前、文字を HTML として解釈しないこと、当てはまらないときの文、どの見せ方でも効くこと。赤を確認する
- [x] T023 [US5] `src/web/board/SearchBox.tsx` を書き、上の帯に置く(T022 を通す)。T009 の関数を使う。描き直しでもキーワードは残す
- [x] T024 [P] [US5] E2E `test/e2e-web/filter-tasks/` に9つ(`pick-a-keyword-from-suggestions`、
  `filter-by-assignee`、`filter-by-milestone`、
  `filter-by-tag`、`combine-keywords`、`remove-a-keyword`、`see-no-match`、`apply-to-every-view`、`reset-when-reopened`)

---

## Phase 8: Polish と確かめ

- [x] T025 [P] 控えを作り直した起動で、上の帯の上に「保存した内容の形が変わりました。全部取り直してください」を出す
  (`cacheRebuilt`。設計 PR #92)。jsdom のテストを先に書く
- [x] T026 Web の E2E が通ったあと、同じ id の拡張機能の E2E(`test/e2e/switch-task-view/` の8ファイル)を消す。拡張機能の E2E の残りが型の検査を通ること
- [x] T030 一覧とガントの行に、サービスと種類のアイコンを出す(docs/画面構成.md「課題の画面」、
  `switch-task-view/see-pull-request-states-at-a-glance`)。アイコンは `media/icons/` の同梱のファイル(出どころは `media/icons/NOTICE.md`)を、
  同一オリジンのファイルとして配る。`title` と `aria-label` に「GitHub のプルリクエスト」のような名前を付ける。jsdom のテストを先に書く。
  T028 の確かめで、tasks にアイコンのタスクがないことが分かったので足した
- [ ] T027 品質ゲートをすべて通す(docs/品質.md)。ゲートを通すために、検査を弱める変更はしない
- [ ] T028 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 見せ方の切り替え | T010、T013 |
| FR-002 横軸が日付の範囲 | T008、T011〜T013 |
| FR-003 枝とほかの PR と MR | T011〜T013 |
| FR-004 今日の縦線とイナズマ線 | T011〜T013 |
| FR-005 札 | T014〜T016、T030(アイコン) |
| FR-006 札で絞る、並べる | T014〜T016 |
| FR-007 サービスの印 | T017、T018 |
| FR-008 バーンダウン | T019〜T021 |
| FR-009 コントラスト | T029、T015(既存の `contrast.ts` のテストと、テーマごとの CSS 変数) |
| FR-010 状態を保存しない | T010、T024(`reset-when-reopened`) |
| FR-011 tags と milestones | T002〜T005 |
| FR-012 控えの作り直し | T004〜T007、T025 |
| FR-013 候補 | T009、T022〜T024 |
| FR-014 キーワードで絞る | T009、T022〜T024 |
| FR-015 検索で取りに行かない | T022、T024 |

## 依存と順序

- Phase 1 → Phase 2 → ストーリー。T002 と T003 は型を変えるので、最初に行う。T005 は T003 のあと。T029 は T012 の前。
- US1 のあとに US2(枝の札を描くため)。US3 は US1 と US4 のあと。US5 は Phase 2 のあと、いつでもよい。
- 同じファイル(`BoardPage.tsx`、`TaskList.tsx`、`playwright.config.ts`)の変更は、順に行う。

## 実装の方針

- MVP は、Phase 1、2、US1。
- 作業が大きいので、Phase ごとに、進捗と残りを報告する。

## Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| High | FR-009 は、札とチャートの色を明るいテーマと暗いテーマで満たすことを求めるが、いまの Web の画面には CSS がなく、テーマを切り替える作業がなかった | T029 を足し、Phase 2 に置いた(docs/画面構成.md「色」) |
| Low | 既存の `src/core/tags.ts` の `Tag`(PR と MR の状態の札)と、課題のタグ(`Task.tags`)の名前が近い | research R3 に書き分けを書いた。コードの名前は変えない |

- Critical はない。constitution との食い違いはない。Design Feedback の1行は設計 PR #92 が引き受け、マージ済み。
- FR-001〜FR-015 は、すべて作業に結び付いている。17シナリオに E2E が1つずつある(T013 に4、T016 に2、T018 に1、T021 に1、T024 に9)。
