# Tasks: Web の課題の画面(表示、更新、全部取り直し)(web-task-board)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/http.md](contracts/http.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。
控えの読み書きはユニットとプロパティ(実 SQLite)。経路は `app.request()`。呼び先の上書きは MSW。画面は jsdom。
16シナリオは Playwright の E2E を1つずつ。名前はシナリオの id。スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #82、#83、#84 が plan.md の Design Feedback の3行を引き受ける(どれも pr-open)。
3つのマージが、この機能の PR のマージの前に要る。実装中に `docs/` と constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
製品のコードに、テストのための分岐は入れない。拡張機能のビルドとテストは壊さない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US4(spec.md のユーザーストーリー)

## Phase 1: Setup

- [ ] T001 最新の main で、`pnpm install --frozen-lockfile`、`pnpm run typecheck`、`pnpm run test` が通ることを確かめる。実行時の依存は足さない

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [ ] T002 `src/extension/refresh.ts` と `refetch.ts` を、中身を変えずに `src/server/sync/` へ移す(`git mv`)。
  `src/extension/commands.ts` と、既存のユニットテストの import を直す。`pnpm run typecheck`、`pnpm run test`、`pnpm run build` が通ること
- [ ] T003 [P] 読み取り専用の検査(`eslint.readonly.config.js`)と、カバレッジの対象(`vitest.config.ts`)に、`src/server/sync/` が入っていることを確かめる
- [ ] T004 [P] ユニットテスト `test/unit/db/cache.test.ts`(一時フォルダーの実 SQLite)。`0002` で控えのテーブルができる。
  `CacheFile` を保存して読み戻すと同じ(`review`、`refs`、`commentRefs`、`refetch` の続きと `seenIds` を含む)。
  取得元ごとに1つのトランザクションで、途中で失敗した取得元は前のまま、ほかの取得元は変わらない。
  使っていない取得元は消える(外部キーで、タスクと参照も消える)。トークンの値の列がない。赤を確認する
- [ ] T005 `src/db/migrations/0002_cache.sql`、`src/db/cache-read.ts`、`src/db/cache-write.ts` を書く(T004 を通す。
  data-model.md、research R2)
- [ ] T006 [P] プロパティテスト `test/property/cache-store.property.test.ts`。どんな `CacheFile` でも保存して読み戻すと同じ。
  同じ保存を2回しても同じ(docs/品質.md の「控えの保存」の2行)。T005 のあとに通す
- [ ] T007 [P] ユニットテスト `test/unit/config/api-base.test.ts` と、アダプターの MSW のテストに、呼び先の上書きを足す。
  4つの環境変数の受け付ける形(`http://127.0.0.1`、`http://localhost`、`https://` だけ。末尾の `/` なし)。
  上書きしたときの呼び先と、リダイレクトと次のページの「同じホスト」の判定。GitLab の GraphQL は `/api/v4` を `/api/graphql` に替える(設計 PR #84)。
  上書きがなければ、いまの呼び先のまま。赤を確認する
- [ ] T008 `src/config/env.ts` に呼び先の上書きの読み取りを足し、`src/adapters/` の呼び先を作るところで使う(T007 を通す。research R5)。
  上書きは引数で渡し、アダプターは `process.env` を読まない
- [ ] T009 [P] `src/extension/open-task.ts` の `resolveOpenableUrl` を `src/core/open-url.ts` へ移し、拡張機能はそこから使う。
  既存のテストを移す。中身は変えない
- [ ] T010 [P] `src/core/messages.ts` に `NavProject`、`NavResponse`、`BoardState` を足す(data-model.md)
- [ ] T011 [P] ユニットテスト `test/unit/server/board.test.ts`。設定(012 の DB)と控えから、ナビゲーションの案件の一覧
  (取得元の名前、前回の失敗の印、取得元のない案件の名前)と、範囲ごとの状態を作る。名寄せした担当者の名前が入る。
  `openUrl` は条件を満たすタスクだけ。参照と元の担当の表記は入らない。赤を確認する
- [ ] T012 `src/server/board.ts` を書く(T011 を通す)。既存の `parseSettings`、`buildState`、`resolveOpenableUrl` を使う。
  更新中の印(research R6)もここに持つ

**Checkpoint**: 控えの SQLite、呼び先の上書き、状態の組み立てができた。

---

## Phase 3: User Story 1 - 案件を選んで、前回取った課題を見る(Priority: P1)🎯 MVP

**Goal**: ナビゲーションで範囲を選び、控えの課題を一覧で見る。外へは通信しない。

**Independent Test**: 控えに課題を入れた DB で範囲を選び、並びと絞りと、外への要求が0件であることを確かめる。

- [ ] T013 [P] [US1] ユニットテスト `test/unit/server/routes-state.test.ts`(`app.request()`)。範囲なしは `NavResponse`、
  範囲ありは `BoardState`、知らない案件と取得元は 404。Host と Origin の検査と認証スロットを通る。外への要求が0件。赤を確認する
- [ ] T014 [US1] `src/server/routes/board.ts` に `GET /api/state` を書き、`src/server/app.ts` に結ぶ(T013 を通す。contracts/http.md)
- [ ] T015 [P] [US1] ユニットテスト `test/unit/web/board/*.test.tsx`(jsdom)。ナビゲーションの木(案件、サービス、取得元。デフォルトでないホストの印、失敗の印)、
  一覧の列(docs/画面構成.md の「一覧」。札の列は除く)、更新を押すよう伝える文、取得元のない案件の知らせ。文字は HTML として解釈しない。赤を確認する
- [ ] T016 [US1] `src/web/App.tsx` のナビゲーションを木にし、`src/web/board/BoardPage.tsx`、`TaskList.tsx`、`api.ts` を書く。
  範囲は URL のクエリで持つ(T015 を通す)
- [ ] T017 [P] [US1] E2E `test/e2e-web/view-project-tasks/` に5つ(`view-all-services-of-a-project`、
  `view-one-service-of-a-project`、
  `view-one-connection-of-a-project`、`view-a-project-never-refreshed`、`view-a-project-without-connections`)。
  控えは、更新を押して作る(Backlog の CSV と偽のサーバー)。外への要求(偽のサーバーへの要求)は、画面を開く間0件

**Checkpoint**: 課題を見られる。

---

## Phase 4: User Story 2 - 更新を押して、変わった課題だけを取る(Priority: P1)

**Goal**: 更新で、見せている範囲の取得元から変わった課題だけを取り、控えに統合して見せる。失敗した取得元は残す。

**Independent Test**: 偽のサーバーと CSV で更新を押し、統合、失敗、上限、コメント、PR と MR の状態、案件ごとのトークンを確かめる。

- [ ] T018 [P] [US2] ユニットテスト `test/unit/server/routes-refresh.test.ts`。`POST /api/refresh` が範囲の取得元だけを更新し、新しい状態を返す。
  更新中は 409(本文は空)。失敗した取得元は前のまま。トークンの環境変数がない取得元は取りに行かず、足りない名前だけを伝える。
  トークンの値が応答とログと DB にない。赤を確認する
- [ ] T019 [US2] `POST /api/refresh` を書く(T018 を通す)。
  `src/server/sync/refresh.ts` の `refreshSources` に、Web 用の `RefreshDeps`
  (トークンは `env.ts`、送る前の確かめは常に要らない、呼び先の上書き)を渡し、結果を T005 で保存する
- [ ] T020 [US2] 上の帯の更新ボタン、更新中の印、取得元ごとの失敗と取りきれていないことの表示を、`BoardPage.tsx` に足す
- [ ] T021 [P] [US2] Playwright の `webServer` に、偽のサーバー(`test/fake-api/server.ts`)を起こす仕組みと、呼び先の上書きの環境変数を足す。
  偽のサーバーの返事は、テストごとに決められるようにする
- [ ] T022 [P] [US2] E2E `test/e2e-web/refresh-project-tasks/` に7つ(`refresh-changed-tasks`、
  `keep-tasks-when-a-service-fails`、
  `stop-before-all-changes-arrive`、`read-comments-in-batches`、`refresh-pull-request-states`、
  `refresh-with-a-project-token`、`refresh-from-a-backlog-csv`)

---

## Phase 5: User Story 3 - 全部取り直して、消えた課題を片付ける(Priority: P2)

**Goal**: 全部取り直すで、消えた課題を控えから外す。何回かに分けて取れる。

**Independent Test**: 偽のサーバーで課題を消してから全部取り直し、外れることと、続きから取れることを確かめる。

- [ ] T023 [P] [US3] ユニットテスト `test/unit/server/routes-refetch.test.ts`。全部の案件の取得元を取り直す。続きは SQLite に残り、次の回で続ける。
  更新中は 409。赤を確認する
- [ ] T024 [US3] `POST /api/refetch` と、上の帯の「全部の案件を取り直す」ボタンを書く(T023 を通す。設計 PR #82)
- [ ] T025 [P] [US3] E2E `test/e2e-web/refetch-all-tasks/` に3つ(`refetch-every-task`、`refetch-in-several-rounds`、
  `keep-tasks-when-a-refetch-fails`)

---

## Phase 6: User Story 4 - 元の課題を開く(Priority: P2)

- [ ] T026 [US4] 一覧の題名を、`openUrl` があるときだけ `<a target="_blank" rel="noopener noreferrer">` にする
- [ ] T027 [P] [US4] E2E `test/e2e-web/open-original-task/open-a-task-in-its-service.spec.ts`。新しいタブで元のページが開く。
  条件に合わない URL はリンクにならない

---

## Phase 7: Polish と確かめ

- [ ] T028 [P] 012 で残した E2E を足す。`edit-settings/edit-members-in-settings` に、対応表を直すと課題の画面の担当が同じ名前にまとまることを足す
- [ ] T029 [P] コンテナを作り直しても控えが残ることを、CI の `image` ジョブで確かめる(設定に加えて、控えの行が残ること)
- [ ] T030 Playwright の16の E2E が通ったあと、同じ id の拡張機能の E2E(`test/e2e/` の16ファイル)を消し、`test/e2e/run.mjs` の一覧
  (`legacy`、`csv` の回など)から外す。拡張機能の E2E の残りが通ること
- [ ] T031 品質ゲートをすべて通す(docs/品質.md)。ゲートを通すために、検査を弱める変更はしない
- [ ] T032 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 控えを SQLite に | T004〜T006、T029 |
| FR-002 範囲を選んで見る | T011〜T017 |
| FR-003 開くだけで通信しない | T013、T017 |
| FR-004 並び | T011、T017 |
| FR-005 更新 | T018〜T022 |
| FR-006 全部取り直し | T023〜T025 |
| FR-007 ページの上限 | T018、T022、T025 |
| FR-008 失敗した取得元を残す | T004、T018、T022、T025 |
| FR-009 更新中の2回目を断る | T012、T018、T023 |
| FR-010 取得だけ | T002、T003 |
| FR-011 元の課題を開く | T009、T011、T026、T027 |
| FR-012 名寄せした名前 | T011、T028 |
| FR-013 つながり | T011 |
| FR-014 Host、Origin、認証 | T013、T018、T023 |

## 依存と順序

- Phase 1 → Phase 2 → ストーリー。T002 は最初(ファイルを移すので、ほかの作業とぶつかる)。
- US1 のあとに US2(更新で控えを作るので)。US3、US4 は US2 のあと。
- 同じファイル(`app.ts`、`BoardPage.tsx`、`playwright.config.ts`)の変更は、順に行う。

## 実装の方針

- MVP は、Phase 1、2、US1。ここで止めて、控えに入れた課題が見られることを確かめる。
- 作業が大きいので、Phase ごとに、進捗と残りを報告する。

## Analyze(2026-12-26)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | spec の Edge Case「設定から消えた取得元の控えは、次の保存のときに消える」が、docs の「次に更新か全部取り直しで控えを保存するとき」とずれていた | spec を docs に合わせた。T004 が確かめる |
| Medium | spec の Edge Case「トークンの環境変数がない取得元は取りに行かない」に対応する確認がなかった | T018 に足した(既存の `tokenFailure` の決まり) |
| Low | spec の Edge Case「マイグレーションのあとに全部取り直すよう伝える」の作業がなかった | `0002` は控えを初めて作るだけで、伝える文は出ないと spec に書いた。作り直すマイグレーションを足す機能で、伝える仕組みを作る |
| Low | 同じ id の拡張機能の E2E を消すと、拡張機能の `legacy`(控えの版 1)の回もなくなる | 拡張機能は 015 で消す。012 と同じ扱いにする(T030) |

- Critical と High はない。constitution との食い違いはない。
- FR-001〜FR-014 は、すべて作業に結び付いている。16シナリオに E2E が1つずつある。
- Design Feedback の3行は、設計 PR #82、#83、#84 が引き受ける(どれも pr-open)。
