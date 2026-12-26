# Tasks: ダッシュボードでの設定の編集(settings-screen)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/settings-api.md](contracts/settings-api.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。検査はユニットとプロパティ。
6つのシナリオ(`edit-settings/*`)は、E2E を1つずつ。E2E のファイル名とテスト名は、シナリオの id にそろえる。
スクリプトや文書の中身を読むテストは作らない。製品のコードに、テストのための分岐は入れない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #74 はマージ済み。plan.md の Design Feedback の全行は merged。
この機能の実装は、011(container-web-foundation)の土台(SQLite の保存先、マイグレーション、画面の枠、Host/Origin ガード、
認証スロット、Playwright の起動)がマージされてから始める。
011 が設定を保存する入口を先に用意しているときは、それを置き換えず、T011 で検査と版の確認を足す。011 の土台がないと、T001 の確認が通らない。
実装中に `docs/` と constitution は書き換えない。食い違いを見つけたら止めて人に聞く。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [ ] T001 011 の土台が `main` にあり、`pnpm install --frozen-lockfile` と `pnpm run typecheck` が終了コード0で通ることを確かめる。
  実行時の依存は足さない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [ ] T002 `src/core/messages.ts` に `Settings`、`Project`、`SourceObject`、`Credential`、`Member`、`SettingsError`、
  `EnvPresence` の型を足す
  ([data-model.md](data-model.md#型srccoremessagests))。トークンの値の項目は作らない。`pnpm run typecheck` が終了コード0になること
- [ ] T003 [P] ユニットテスト `test/unit/validate-settings.test.ts` を書く。入口が JSON を `SettingsDraft` に直して `validateDraft` を呼ぶこと。
  [data-model.md](data-model.md#検査) の表の各行について、正しい入力は通り、違う入力は決まった `path` と `code` を返すこと。間違いは見つかった分すべてを返すこと。
  返す `path` と `code` に入力の文字列が入らないこと(FR-006、FR-007、FR-016、SC-003)。赤を確認する
- [ ] T004 [P] プロパティテスト `test/property/validate-settings.property.test.ts` を書く。
  どんな入力(`unknown`)でも例外を投げず「正しい設定」か「間違いの一覧」を返すこと。
  通った設定は、もう一度通しても同じこと。通った設定の案件の名前とキーに重なりがないこと。T005 のあとに通す
- [ ] T005 `src/config/validate-settings.ts` に、JSON を `SettingsDraft` に直して既存の `validateDraft` を呼ぶ薄い関数を実装する(T003 を通す。
  HTTP も DB も知らない)。
  検査は新しく作らない。フォルダーの設定の足し合わせ(`userRules`、`location`)は、Web では使わない。上限の定数は `settings-messages.ts` のものを使う
- [ ] T006 [P] ユニットテスト `test/unit/settings-db.test.ts` を書く。設定が一時ファイルの DB に保存され、読み戻せること。
  版が同じときだけ書いて 1 増えること。版が違うときは何も書かないこと。途中で失敗したら3つとも書かれないこと。
  `service` の空文字列が `NULL` で入ること(FR-005、FR-011、SC-002、SC-006)。赤を確認する
- [ ] T007 `src/db/settings-read.ts` と `src/db/settings-write.ts` を実装する(T006 を通す)。読むときも T005 の検査を通し、
  通らない行は使わずに通知する(場所だけ。値は入れない)。
  版の確認と書き込みは1つのトランザクション。控えのテーブルには触れない。ESLint の `no-restricted-imports` で、
  `src/mcp/` から `settings-write` を import できないことを確かめる(FR-013)
- [ ] T008 [P] ユニットテスト `test/unit/env-presence.test.ts` を書く。名前は、保存済みの設定(`tokenEnv`、デフォルトの3つ、キーのある案件の `_<キー>` 付き)から決まること。
  値が空の文字列は `false`。200件を超えるときは調べずに `too-many`。値が応答に入らないこと(FR-008、FR-009)。赤を確認する
- [ ] T009 `src/config/env-presence.ts` に、環境変数の map と名前の集まりを受け取る純粋な関数を実装する(T008 を通す)
- [ ] T010 [P] ユニットテスト `test/unit/settings-routes.test.ts` を書く。[docs/画面構成.md](../../docs/画面構成.md#http-api) の応答の表の各行
  (200、409、422)を、`GET /api/settings`、`PUT /api/settings`、`GET /api/env-presence` について確かめる。
  409 は検査より先で、中身を検査しないこと。413(本文が 8 MiB 超)と 415 は、docs の表にないので、
  [contracts/settings-api.md](contracts/settings-api.md) のとおり確かめる。保存と画面を開くことで、外部サービスへの要求が0件であること(FR-010、SC-005)。赤を確認する
- [ ] T011 `src/server/routes/settings.ts` に3つの経路を実装し、011 のミドルウェアの処理順(Host/Origin ガード、認証スロット)の下に置く(T010 を通す。FR-014)

**Checkpoint**: 検査、保存、環境変数の有無、API ができた。画面のストーリーを始められる。

---

## Phase 3: User Story 1 - 画面で案件を足し、取得元の URL を入れる (P1) 🎯 MVP

**Goal**: 設定の画面を開き、案件を足して保存すると、案件の一覧に並ぶ。コンテナを作り直しても残る。

**Independent Test**: quickstart の「案件を足す」「残る」「外に出ない」。

- [ ] T012 [P] [US1] E2E `test/e2e/edit-settings/open-the-settings-screen.test.ts`(Playwright)を書く。ナビゲーションから設定を開くと、
  今の設定が並ぶ。
  すでに開いていれば、新しく開かず、その画面が前に出る。開いただけで設定は変わらず、外部へ取りに行かない(FR-001、FR-010)。赤を確認する
- [ ] T013 [P] [US1] E2E `test/e2e/edit-settings/add-a-project-in-settings.test.ts` を書く。名前、キー、取得元の URL を入れて保存すると、
  案件の一覧に並ぶ。
  コンテナを作り直して同じボリュームをつなぐと残る。保存しただけでは外部へ取りに行かない(FR-002、FR-005、FR-010、SC-001、SC-002)。赤を確認する
- [ ] T014 [P] [US1] ユニットテスト `test/unit/settings-dirty.test.ts`(jsdom)を書く。`src/web/settings/dirty.ts` が、
  既存の `SettingsDraft` と、最後に読んだ設定との違い(保存していない変更)を判定すること。
  案件の追加、直し、削除、上下の並べ替え。取得元の `startField`、`dueField`、`csv` を読み込んだ値のまま保つこと(FR-002)。赤を確認する
- [ ] T015 [US1] `src/web/settings/dirty.ts` を実装する(T014 を通す)。下書きの型と変換は、
  既存の `settings-draft.ts` の `draftFromSettings` と `draftToSettings` を使う
- [ ] T016 [US1] `src/web/settings/SettingsPage.tsx` と `ProjectsTable.tsx` を実装する。3つの表のタブの枠、保存ボタン、保存していない変更の印。
  文字は `textContent` で、入力欄の値は `value` で入れる(FR-018)。`/settings` の経路に結ぶ(T012、T013 を通す)

**Checkpoint**: 案件を画面で足して残せる。これで MVP。

---

## Phase 4: User Story 2 - トークンの取得元の環境変数を割り当てる (P1)

**Goal**: URL の頭と環境変数の名前を入れて保存すると、名前の横に「ある」「ない」が出る。値はどこにも出ない。

**Independent Test**: quickstart の「割り当てと「ある」」「「ない」」「値が出ない」。

- [ ] T017 [P] [US2] E2E `test/e2e/edit-settings/assign-a-token-in-settings.test.ts` を書く。環境変数を渡して起動したコンテナでは「ある」、
  渡していないコンテナでは「ない」。
  入れている途中の名前は「保存すると分かります」。トークンの値が、設定の保存先、画面、API の応答、ログのどこにも出ない(FR-003、FR-008、SC-004)。赤を確認する
- [ ] T018 [US2] `src/web/settings/CredentialsTable.tsx` を実装する。URL の頭、サービス(空でもよい)、環境変数の名前、「ある」「ない」。
  `GET /api/env-presence` を保存のあとと読み込みのあとに呼ぶ。キーのある案件の `_<キー>` 付きの名前は、行の下に並べる。
  新しい名前を足したときは、コンテナの起動し直しが要ることを1行出す(FR-009)。値を入れる欄は置かない(T017 を通す)

---

## Phase 5: User Story 3 - 間違った設定は保存せず、直せる (P1)

**Goal**: 形の違う URL や重なる名前とキー、不正な環境変数の名前は保存されず、項目の横に理由が出る。

**Independent Test**: quickstart の「間違い」。

- [ ] T019 [P] [US3] E2E `test/e2e/edit-settings/refuse-invalid-settings.test.ts` を書く。形の違う URL、重なるキー、不正な環境変数の名前で保存を押すと、
  保存されず、入れた内容は残り、項目の横に理由が出る。直してから保存し直せる(FR-006、FR-007、SC-003)。赤を確認する
- [ ] T020 [P] [US3] ユニットテスト `test/unit/settings-errors.test.ts`(jsdom)を書く。422 の `path` から項目を見つけ、`code` から固定の文を作ること。
  理由は入力欄と結び付く(`aria-describedby`)こと(FR-017)。赤を確認する
- [ ] T021 [US3] 422 の理由を項目の横に出す部品を、`SettingsPage.tsx` と3つの表に足す(T019、T020 を通す)

---

## Phase 6: User Story 4 - 別のタブで変わった設定を取り違えない (P2)

**Goal**: 古い内容で上書きしない。下書きがなければ読み直し、あれば選べる。

**Independent Test**: quickstart の「版の違い」。

- [ ] T022 [P] [US4] E2E `test/e2e/edit-settings/reload-settings-changed-outside.test.ts` を書く。2つのタブで開き、片方で保存する。
  もう片方は、ページが見える状態に戻ったときに、下書きがなければ読み直し、あれば「設定が外で変わりました」と出して選ばせる。
  保存を押すと 409 で、選べる(FR-011、FR-012、SC-006)。赤を確認する
- [ ] T023 [P] [US4] ユニットテスト `test/unit/settings-revision.test.ts`(jsdom)を書く。
  `visibilitychange` で `GET /api/settings` を呼び、
  `revision` が違うとき、下書きなしは読み直し、下書きありは選びを出すこと。定期の問い合わせをしないこと。赤を確認する
- [ ] T024 [US4] `SettingsPage.tsx` に、版の比較と、読み直すか残すかの選びを実装する(T022、T023 を通す)。
  保存していない変更があるときだけ、ブラウザの離れる前の確認を出す(FR-015)

---

## Phase 7: User Story 5 - 担当者の対応表を直す (P2)

**Goal**: 対応表に1人足して保存できる。名前が重なるときは保存されない。

**Independent Test**: spec の US5。

- [ ] T025 [P] [US5] E2E `test/e2e/edit-settings/edit-members-in-settings.test.ts` を書く。1人足して保存すると、課題の画面の担当が同じ名前にまとまる。
  重なる名前は保存されず、その名前の横に理由が出る(FR-004)。赤を確認する
- [ ] T026 [US5] `src/web/settings/MembersTable.tsx` を実装する(T025 を通す)

---

## Phase 8: Polish と確かめ

- [ ] T027 [P] キーボードだけで3つの表とタブを操作でき、入力欄に読み上げの名前が付き、タブが `role=tab` で伝わることを、ユニット(jsdom)で確かめる(FR-017)
- [ ] T028 [P] 上限いっぱいの設定(各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字)の検査と保存が、1秒以内に終わることを、
  ユニットで確かめる([quickstart.md](quickstart.md))。
  上限を超える入力は、保存されずに断られること(FR-016)
- [ ] T029 [P] トークンの値のダミー文字列を環境変数に渡し、SQLite のファイル、`GET` と `PUT` の応答、サーバーのログを探して、1件も見つからないことを E2E で確かめる(SC-004)。
  T017 の確認と重ならないよう、保存先とログを全文で探す
- [ ] T030 品質ゲートをすべて通す([docs/品質.md](../../docs/品質.md))。型検査、ESLint、Prettier、Vitest、fast-check、カバレッジ、StrykerJS、
  Playwright、markdownlint-cli2、gitleaks。
  ゲートを通すために、検査を弱める変更はしない
- [ ] T031 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## Dependencies & Execution Order

- Phase 1 は、011 のマージのあと。Phase 2 は Phase 1 のあと。
- Phase 2 の中: T002 は先。T003、T004、T006、T008、T010 は並行でき(赤を確認する)、それぞれ実装(T005、T007、T009、T011)の前に置く。T011 は T005、T007、T009 のあと。
- US1(Phase 3)は Phase 2 のあと。US2〜US5 は、US1 の `SettingsPage.tsx`(T016)のあと。US2〜US5 の E2E は互いに独立で、並行できる。
- Phase 8 は、使うストーリーのあと。

## Notes

- 既存の VS Code 拡張の E2E(`test/e2e/edit-settings/` の `.test.ts`)は、この機能で Playwright の同名のテストに置き換える。
  拡張機能のコードと、`refuse-folder-save-when-untrusted` の整理は、拡張機能を廃止する別の機能で行う(011 の Assumptions)。
- 設定の画面の中身が増えても、`PUT /api/settings` の入口は1つのまま。
