# Tasks: 検索条件を保存して案件ごとに開く

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)、[data-model.md](data-model.md)、[contracts/saved-searches.md](contracts/saved-searches.md)

**Tests**: constitution 原則 IV により、ユニットテスト、プロパティベーステスト、E2E を先に書き、失敗を確かめてから実装する。
E2E の名前は、製品の記述にあるシナリオの id にそろえる。

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 承認済みの設計ブランチ `design/saved-searches`（設計 PR は未作成・push 待ち）を確認し、`plan.md` の Design Feedback を承認済みに更新する
- [X] T002 承認済み設計文書を読み、`feature/saved-searches` の仕様・計画・契約が一致することを確認する。製品の記述は指定どおり feature ブランチへコピーしない

## Phase 2: Foundational

- [X] T003 [P] `test/unit/db/migrations.test.ts` に、空の DB と既存の設定・控えの DB へ `0004_saved_searches.sql` を適用でき、
  再適用しても変わらないことのテストを書く。赤を確かめる
- [X] T004 [P] `test/unit/server/board-nav.test.ts` に、案件ごとの保存条件を作成順で `GET /api/state` のナビゲーション応答へ含め、
  MCP の読み取り応答へ含めないことのテストを書く。赤を確かめる
- [X] T005 [P] `test/unit/web/board/api.test.ts` に、`savedSearch` をページ URL にだけ含め、`GET /api/state` と更新要求へ送らないことのテストを書く。赤を確かめる
- [X] T006 [P] `src/core/messages.ts`、`src/db/migrations/0004_saved_searches.sql`、`src/db/saved-searches-read.ts` に、
  保存条件の共有型、案件との外部キーを持つ表、検査済みの読み取りを追加する。T003〜T005 を通す

## Phase 3: User Story 1 - 現在のキーワードを名前付きで保存する (Priority: P1) 🎯 MVP

**Goal**: 課題の画面で選んだキーワードの札に名前を付け、案件ごとに保存してナビゲーションへ表示する。

**Independent Test**: 担当者、マイルストーン、タグのキーワードを選び、名前を保存する。
ページを開き直しても同じ案件のナビゲーションに名前が残ることを確かめる。

### Tests for User Story 1

- [X] T007 [P] [US1] `test/unit/core/saved-search.test.ts` に、名前の trim と1〜100文字、同じ案件での大文字小文字を区別しない重複、
  許可したキーワードの種類、空値、種類内重複、種類ごとの10件上限、空のキーワード配列の検査を書く。赤を確かめる
- [X] T008 [P] [US1] `test/property/saved-search.property.test.ts` に、検査を通った保存条件を読み戻してキーワードと名前が失われないこと、
  同じ種類と値の重複を正規化しても検索結果の意味が変わらないことのプロパティを書く。赤を確かめる
- [X] T009 [P] [US1] `test/unit/db/saved-searches.test.ts` に、案件ごとの作成順、空のキーワード配列、保存と読み戻し、同名の拒否、
  案件削除時の連動削除を確かめるテストを書く。赤を確かめる
- [X] T010 [P] [US1] `test/unit/server/saved-searches-route.test.ts` に、`POST /api/saved-searches` の201、404、422、入力値を含めないエラー、
  管理ツールへの要求0件を確かめる契約テストを書く。赤を確かめる
- [X] T011 [P] [US1] `test/unit/web/board/search-box.test.tsx` に、現在の札を保存する操作、名前の入力検査、保存成功後の通知とナビゲーション再取得、
  キーボード操作と読み上げ名を確かめるテストを書く。赤を確かめる
- [X] T012 [P] [US1] `test/e2e-web/view-project-tasks/save-current-keywords.spec.ts` に、
  `saved-searches/save-current-keywords` のシナリオを実装し、保存後のナビゲーション表示、再表示、
  外部偽サーバーへの要求0件を確かめる。赤を確かめる

### Implementation for User Story 1

- [X] T013 [US1] `src/core/saved-search.ts` に、保存条件の名前とキーワードの検査、正規化、エラー種別を実装し、T007〜T008 を通す
- [X] T014 [US1] `src/db/saved-searches-write.ts` と `src/server/routes/saved-searches.ts` に、Web API からだけ使う保存処理と
  `POST /api/saved-searches` を実装する。案件ごとの作成順、トランザクション、既存の422/404/500方針を守り、T009〜T010 を通す
- [X] T015 [US1] `src/server/app.ts`、`src/server/board.ts`、`src/web/NavTree.tsx` に、保存条件をナビゲーションへ出す契約と、
  サービス・取得元の行の後に作成順で表示する部分を実装する。名前とキーワードは文字として描く
- [X] T016 [US1] `src/web/board/api.ts`、`src/web/board/SearchBox.tsx`、`src/web/App.tsx` に、現在の札を名前付きで保存し、
  成功後にナビゲーションを作り直す操作を実装する。T011〜T012 を通す

**Checkpoint**: 保存した条件が同じ案件のナビゲーションに残り、管理ツールへ通信しない。

## Phase 4: User Story 2 - 保存した条件を案件の課題の画面で開く (Priority: P1)

**Goal**: ナビゲーションの保存条件を選ぶか URL を開き、案件全体をそのキーワードで絞って表示する。

**Independent Test**: 保存条件の名前を選び、担当者、マイルストーン、タグの札と課題の絞り込みを確認する。
同じ URL を開き直し、見せ方を変えても条件が残ることを確かめる。

### Tests for User Story 2

- [X] T017 [P] [US2] `test/unit/web/board/api.test.ts` に、`project` と `savedSearch` のページ URL の読み書き、サービス・取得元・PR/MRを
  保存条件 URL に付けないこと、未知の値を画面側で検出できることのテストを書く。赤を確かめる
- [X] T018 [P] [US2] `test/unit/web/board/board-page.test.tsx` に、保存条件のキーワードを初期札へ反映し、札を足し外しても保存条件を変更せず、
  ガント、一覧、バーンダウンのすべてで一致判定を使うことのテストを書く。赤を確かめる
- [X] T019 [P] [US2] `test/unit/web/nav-tree.test.tsx` に、保存条件の名前のリンク先、案件全体を開く URL、文字表示、キーボードと読み上げ名を確かめるテストを書く。
  赤を確かめる
- [X] T020 [P] [US2] `test/e2e-web/view-project-tasks/open-saved-search.spec.ts` に、`saved-searches/open-saved-search` のシナリオを実装し、
  保存条件の適用、ブックマーク相当の再表示、見せ方の切り替え、外部偽サーバーへの要求0件を確かめる。赤を確かめる

### Implementation for User Story 2

- [X] T021 [US2] `src/web/board/api.ts` と `src/web/App.tsx` に、`savedSearch` のページ URL の読み書きと、ナビゲーション応答から
  案件に属する保存条件を解決する処理を実装する。`savedSearch` をサーバーの課題取得や更新要求へ送らない
- [X] T022 [US2] `src/web/NavTree.tsx` と `src/web/board/BoardPage.tsx` に、保存条件を選ぶと案件全体を開き、保存条件のキーワードを
  現在の札へ初期化する処理を実装する。条件がない URL は alert を出し、未絞り込み表示へフォールバックしない
- [X] T023 [US2] `src/web/board/SearchBox.tsx`、`src/web/board/BoardPage.tsx`、`src/web/styles.css` に、保存条件を開いた後の
  ローカルな札の変更と、既存の3つの見せ方への適用を実装する。T017〜T020 を通す

**Checkpoint**: 保存条件の URL を開き直しても同じ条件が復元され、保存内容は画面上の編集で変わらない。

## Phase 5: User Story 3 - 保存した条件を削除し、必要なら元に戻す (Priority: P1)

**Goal**: 名前の横の × で保存条件を即時削除し、直後の通知から元に戻せるようにする。

**Independent Test**: 保存条件を削除して名前が消えることを確認し、通知の元に戻す操作で同じ名前とキーワードが戻ることを確かめる。

### Tests for User Story 3

- [X] T024 [P] [US3] `test/unit/server/saved-searches-route.test.ts` に、`DELETE /api/saved-searches/<id>` の成功、404、別案件の識別子の秘匿、
  削除値の応答、管理ツールへの要求0件を確かめるテストを追加する。赤を確かめる
- [X] T025 [P] [US3] `test/unit/web/nav-tree.test.tsx` と `test/unit/web/app.test.tsx` に、確認なしの削除、×の読み上げ名、元に戻す通知、
  元に戻す成功、同名の復元失敗、削除・復元失敗後のナビゲーション再取得とフォーカスを確かめるテストを書く。赤を確かめる
- [X] T026 [P] [US3] `test/e2e-web/view-project-tasks/delete-and-undo-saved-search.spec.ts` に、
  `saved-searches/delete-and-undo-saved-search` のシナリオを実装し、確認なしの削除、通知からの復元、キーボード操作、外部偽サーバーへの要求0件を確かめる。赤を確かめる

### Implementation for User Story 3

- [X] T027 [US3] `src/server/routes/saved-searches.ts` と `src/db/saved-searches-write.ts` に、案件を確認して保存条件を削除し、
  復元に必要な値を返す処理を実装する。別案件の存在を明らかにせず、T024 を通す
- [X] T028 [US3] `src/web/NavTree.tsx` と `src/web/App.tsx` に、名前リンクと分離した削除ボタン、確認なしの削除、
  `role="status"` の元に戻す通知、通常の作成 API を使う復元、失敗時の再取得を実装する。T025〜T026 を通す
- [X] T029 [US3] `src/web/styles.css` と `src/web/board/api.ts` に、保存条件の削除・復元通知とフォーカス移動を実装し、
  CSP、キーボード、読み上げの既存方針を守る

**Checkpoint**: 保存条件を確認なしで削除でき、通知がある間だけ同じ条件を元に戻せる。

## Phase 6: Polish と品質ゲート

- [X] T030 [P] `test/e2e-web/screenshots/screens.spec.ts` に、保存条件を表示した案件の木と、保存条件で絞った課題の画面を追加し、
  明るいテーマと暗いテーマで撮る
- [X] T031 [P] `test/unit/core/search.test.ts`、`test/unit/web/nav-tree.test.tsx`、
  `test/unit/web/board/board-page.test.tsx` の既存テストを、保存条件 URL と初期札の追加後も既存の検索、
  サービス、PR/MR、日付範囲の契約が保たれるよう更新する
- [X] T032 `CONTRIBUTING.md` と `docs/品質.md` に従い、品質ゲート(format:check、lint、check:read-only、typecheck、test:coverage、build、test:e2e、markdownlint)を通す。検査を弱めない
- [X] T033 実装後、`spec.md`、`plan.md`、`tasks.md`、設計 PR の文書、コードの食い違いを `/speckit.analyze` の形で確かめ、結果を `tasks.md` に記録する
- [X] T034 `.agents/tasks/web-task-board/feature-pr-saved-searches.md` に機能 PR の本文を日本語で書き、設計 PR `FEATURE_PR` への依存、保存・削除・復元、画面のスクリーンショットを記載する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001〜FR-003 保存、案件所属、名前検査 | T007〜T009、T013〜T016 |
| FR-004 ナビゲーション表示と作成順 | T004、T015、T019 |
| FR-005〜FR-007 開く、URL、保存内容の非変更 | T005、T017〜T023 |
| FR-008〜FR-009 削除、元に戻す | T024〜T029 |
| FR-010 アクセシビリティと文字表示 | T011、T019、T025、T026、T029 |
| FR-011 Web API と SQLite、MCP 非変更 | T004、T006、T010、T014、T024、T027 |
| FR-012 失敗時の値秘匿と再取得 | T010、T024、T025、T027、T028 |
| FR-013 無効 URL の扱い | T017、T018、T020、T021、T022 |
| SC-001〜SC-002 保存と再表示 | T011、T012、T015、T016 |
| SC-003〜SC-004 適用、URL、外部要求0件 | T017〜T023 |
| SC-005 削除と復元 | T024〜T029 |
| SC-006 キーボードと読み上げ | T011、T019、T025、T026、T029 |
| SC-007 入力値の非露出 | T007、T010、T024、T027 |

## 依存と順序

- T001〜T002 の設計文書承認・マージが、実装開始の前提である。承認前に実装へ進めない。
- T003〜T006 の DB、共有型、ナビゲーション契約を先に整える。
- US1(T007〜T016)で保存とナビゲーション表示を作り、US2(T017〜T023)がその保存条件を URL から開く。
- US3(T024〜T029)は US1 の保存 API と US2 のナビゲーション表示を使うため、US1・US2 のあとに進める。
- T030〜T034 は3つの User Story の完了後に行う。

## Parallel Opportunities

- T003、T004、T005 は異なる検査対象で並列に赤を確認できる。
- US1 の T007〜T012 は異なるテストファイルで並列に書ける。T013〜T016 はテストの赤を確認した後に順序を守って進める。
- US2 の T017〜T020 は異なるテストファイルで並列に書ける。
- US3 の T024〜T026 は異なるテストファイルで並列に書ける。
- T030 と T031 は実装完了後に並列に進められる。

## Implementation Strategy

### MVP First (User Story 1 only)

1. T001〜T006 で設計承認、DB、共有型、ナビゲーション契約を整える。
2. T007〜T016 で条件の保存とナビゲーション表示を実装する。
3. 保存と再表示、管理ツールへの要求0件を独立して確認する。

### Incremental Delivery

1. US1で保存と一覧表示を成立させる。
2. US2で保存条件を URL から開けるようにする。
3. US3で削除と元に戻すを追加する。
4. T030〜T034 で画面証跡と品質ゲートを通す。

## Analyze（実装後、2026-12-28）

| 確認項目 | 結果 | 根拠 |
| --- | --- | --- |
| 要件と実装 | 合格 | 保存、案件ごとのナビゲーション、URL 復元、削除、元に戻すを実装した |
| タスクとテスト | 合格 | ユニット、プロパティ、API、画面、E2E の保存条件シナリオ3件を実施した |
| 製品の記述との整合 | 合格 | 承認済み設計ブランチの5文書を参照し、feature ブランチへコピーしていない |
| セキュリティ | 合格 | 入力値をエラー本文へ出さず、SQL をパラメーター化し、文字の `style` 属性と MCP 書き込みを追加していない |
| 品質ゲート | 合格 | format、lint、read-only、typecheck、coverage、build、全 E2E、Markdownlint を実施した |

実装中に確認した指摘と対応:

- Medium: ナビゲーション取得前に保存条件 URL の課題画面が描かれると、未絞り込み状態が一瞬出る可能性があった。
  保存条件が解決するまで待ち、解決後に Board を作り直すようにした。
- Medium: 動的な保存条件削除 URL が read-only 検査の固定 API パス判定に合わなかった。
  `/api/` 配下の固定パスと識別子を許可する判定へ拡張し、外部 URL は引き続き拒否する。

Critical と High の指摘はない。

## Notes

- [P] は、異なるファイルで進められ、未完了の別タスクに依存しない作業を示す。
- 保存条件は作成後に編集しない。名前やキーワードを変える場合は新規作成と削除を組み合わせる。
- 実装、テスト、品質ゲートは設計 PR が承認・マージされた後に行う。
