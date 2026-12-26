# Tasks: ダッシュボードでの設定の編集(settings-screen)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/settings-api.md](contracts/settings-api.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。検査はユニットとプロパティ。
6つのシナリオ(`edit-settings/*`)は、E2E を1つずつ。E2E のファイル名とテスト名は、シナリオの id にそろえる。
スクリプトや文書の中身を読むテストは作らない。製品のコードに、テストのための分岐は入れない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #74、#76、#80 はマージ済み。plan.md の Design Feedback の全行は merged。
011(PR #79)がマージ済みで、土台(SQLite の保存先、マイグレーション、画面の枠、Host/Origin ガード、認証スロット、Playwright)に加えて、
`GET` と `PUT /api/settings`、既存の検査を使う `src/config/settings-api.ts`、`src/db/settings-read.ts` と `settings-write.ts` も入っている。
それを置き換えず、足りないもの(`GET /api/env-presence`、行数の上限の `code`、画面、E2E)だけを足す。
011 で済んだ作業は、`[x]` にして、011 のどのファイルとテストが引き受けたかを書く。
実装中に `docs/` と constitution は書き換えない。食い違いを見つけたら止めて人に聞く。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 011 の土台が `main` にあり(PR #79)、`pnpm install --frozen-lockfile` と `pnpm run typecheck` が終了コード0で通ることを確かめる。
  実行時の依存は足さない(plan Technical Context)

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [x] T002 HTTP API の型。011 の `src/core/messages.ts`(`SettingsDocument`、`SettingsResponse`、`ConflictResponse`、
  `ValidationErrorResponse`、`ValidationIssue`)が引き受けた。この機能では `EnvPresenceResponse` だけを T009 で足す
- [x] T003 検査の入口のユニット。011 の `test/unit/config/settings-api.test.ts`(`checkSettings`、`usableSettings`)が引き受けた。
  `path` は `projects[1].sources[0]` の形、`code` は `IssueKind`、入力の文字列を返さない
- [x] T004 検査のプロパティ。011 の `test/property/settings-roundtrip.property.test.ts` が引き受けた
- [x] T005 検査の入口。011 の `src/config/settings-api.ts` が、`draftFromSettings` と `validateDraft` を使う薄い入口として引き受けた。
  名前は plan の初版の `validate-settings.ts` から変わった
- [x] T005a [P] 行数などの上限を超えたときの `code` を、[contracts/settings-api.md](contracts/settings-api.md) のとおり `shape` にする。
  011 は `too-many` を返している(`IssueKind` にない名前)。`test/unit/config/settings-api.test.ts` の期待を先に直し、赤を確認してから
  `src/config/settings-api.ts` を直す(FR-016)
- [x] T006 保存のユニット。011 の `test/unit/db/settings.test.ts` と `test/unit/db/persistence.test.ts` が引き受けた。
  `service` の空は `NULL` で入る(`credentials.service` は `NULL` を許す列)
- [x] T007 `src/db/settings-read.ts` と `settings-write.ts`。011 が引き受けた。`src/mcp/` から書く関数を import できない ESLint の決まりは、
  `src/mcp/` を作る MCP の機能で足す(この機能では `src/mcp/` がないので、決まりを確かめる相手がない)。
  FR-013 は、設定を変える入口が `PUT /api/settings` の1つだけであることで満たす
- [x] T008 [P] ユニットテスト `test/unit/config/env-presence.test.ts` を書く。
  名前は、保存済みの設定(`tokenEnv`、デフォルトの3つ、キーのある案件の `_<キー>` 付き)から決まること。
  値が空の文字列は `false`。200件を超えるときは調べずに `too-many`。値が応答に入らないこと(FR-008、FR-009)。赤を確認する
- [x] T009 `src/config/env-presence.ts` に、環境変数の map と設定を受け取る純粋な関数を実装する(T008 を通す)。
  `src/core/messages.ts` に `EnvPresenceResponse` を足す。名前の作り方は、既存の `src/core/token-names.ts` を使い、二重に書かない
- [x] T010 [P] ユニットテスト `test/unit/server/routes-env-presence.test.ts`(`app.request()`)を書く。
  `GET /api/env-presence` の 200 と 422([docs/画面構成.md](../../docs/画面構成.md#http-api) の表)、名前を受け取らないこと、
  Host と Origin と認証スロットを通ること、外部への要求が0件であること(FR-009、FR-010、FR-014)。
  `GET` と `PUT /api/settings` の 200、409、413、415、422 は、011 の `test/unit/server/routes-settings.test.ts` が引き受けた。赤を確認する
- [x] T011 `src/server/routes/env-presence.ts` を書き、`src/server/app.ts` で `/api/env-presence` に結ぶ(T010 を通す)。
  環境変数は、`src/config/env.ts` から受け取る(`process.env` を直接読まない)

**Checkpoint**: 検査、保存(011)、環境変数の有無、API ができた。画面のストーリーを始められる。

---

## Phase 3: User Story 1 - 画面で案件を足し、取得元の URL を入れる (P1) 🎯 MVP

**Goal**: 設定の画面を開き、案件を足して保存すると、案件の一覧に並ぶ。コンテナを作り直しても残る。

**Independent Test**: quickstart の「案件を足す」「残る」「外に出ない」。

- [x] T012 [P] [US1] E2E `test/e2e-web/edit-settings/open-the-settings-screen.spec.ts`(Playwright)を書く。ナビゲーションから設定を開くと、
  今の設定が並ぶ。
  すでに開いていれば、新しく開かず、その画面が前に出る。開いただけで設定は変わらず、外部へ取りに行かない(FR-001、FR-010)。赤を確認する
- [x] T013 [P] [US1] E2E `test/e2e-web/edit-settings/add-a-project-in-settings.spec.ts` を書く。名前、キー、取得元の URL を入れて保存すると、
  案件の一覧に並ぶ。
  ページを開き直しても残る。保存しただけでは外部へ取りに行かない(FR-002、FR-010、SC-001)。
  コンテナを作り直しても残ること(FR-005、SC-002)は、011 の CI の `image` ジョブと `test/unit/db/persistence.test.ts` が確かめる。赤を確認する
- [x] T014 [P] [US1] ユニットテスト `test/unit/web/settings/draft.test.ts`を書く。`src/web/settings/dirty.ts` が、
  既存の `SettingsDraft` と、最後に読んだ設定との違い(保存していない変更)を判定すること。
  案件の追加、直し、削除、上下の並べ替え。取得元の `startField`、`dueField`、`csv` を読み込んだ値のまま保つこと(FR-002)。赤を確認する
- [x] T015 [US1] `src/web/settings/draft.ts` を実装する(T014 を通す)。下書きの型は既存の `SettingsDraft` を使う。
  変換は、`settings-draft.ts` が `node:os` と `node:path` を引いてブラウザで使えないので、同じ決まり(空の項目を省く)を `draft.ts` に書いた。検査は画面ではしない
- [x] T016 [US1] `src/web/settings/SettingsPage.tsx` と `ProjectsTable.tsx` を実装する。3つの表のタブの枠、保存ボタン、保存していない変更の印。
  文字は `textContent` で、入力欄の値は `value` で入れる(FR-018)。`/settings` の経路に結ぶ(T012、T013 を通す)

**Checkpoint**: 案件を画面で足して残せる。これで MVP。

---

## Phase 4: User Story 2 - トークンの取得元の環境変数を割り当てる (P1)

**Goal**: URL の頭と環境変数の名前を入れて保存すると、名前の横に「ある」「ない」が出る。値はどこにも出ない。

**Independent Test**: quickstart の「割り当てと「ある」」「「ない」」「値が出ない」。

- [x] T017 [P] [US2] E2E `test/e2e-web/edit-settings/assign-a-token-in-settings.spec.ts` を書く。
  `playwright.config.ts` の `webServer` に渡したダミーの環境変数の名前では「ある」、渡していない名前では「ない」。
  入れている途中の名前は「保存すると分かります」。トークンの値が、設定の保存先、画面、API の応答、ログのどこにも出ない(FR-003、FR-008、SC-004)。赤を確認する
- [x] T018 [US2] `src/web/settings/CredentialsTable.tsx` を実装する。URL の頭、サービス(空でもよい)、環境変数の名前、「ある」「ない」。
  `GET /api/env-presence` を保存のあとと読み込みのあとに呼ぶ。キーのある案件の `_<キー>` 付きの名前は、行の下に並べる。
  新しい名前を足したときは、コンテナの起動し直しが要ることを1行出す(FR-009)。値を入れる欄は置かない(T017 を通す)

---

## Phase 5: User Story 3 - 間違った設定は保存せず、直せる (P1)

**Goal**: 形の違う URL や重なる名前とキー、不正な環境変数の名前は保存されず、項目の横に理由が出る。

**Independent Test**: quickstart の「間違い」。

- [x] T019 [P] [US3] E2E `test/e2e-web/edit-settings/refuse-invalid-settings.spec.ts` を書く。形の違う URL、重なるキー、不正な環境変数の名前で保存を押すと、
  保存されず、入れた内容は残り、項目の横に理由が出る。直してから保存し直せる(FR-006、FR-007、SC-003)。赤を確認する
- [x] T020 [P] [US3] ユニットテスト `test/unit/web/settings/settings-errors.test.tsx`(jsdom)と `issues.test.ts`を書く。
  422 の `path` から項目を見つけ、`code` から固定の文を作ること。
  理由は入力欄と結び付く(`aria-describedby`)こと(FR-017)。赤を確認する
- [x] T021 [US3] 422 の理由を項目の横に出す部品を、`SettingsPage.tsx` と3つの表に足す(T019、T020 を通す)

---

## Phase 6: User Story 4 - 別のタブで変わった設定を取り違えない (P2)

**Goal**: 古い内容で上書きしない。下書きがなければ読み直し、あれば選べる。

**Independent Test**: quickstart の「版の違い」。

- [x] T022 [P] [US4] E2E `test/e2e-web/edit-settings/reload-settings-changed-outside.spec.ts` を書く。2つのタブで開き、片方で保存する。
  もう片方は、ページが見える状態に戻ったときに、下書きがなければ読み直し、あれば「設定が外で変わりました」と出して選ばせる。
  保存を押すと 409 で、選べる(FR-011、FR-012、SC-006)。赤を確認する
- [x] T023 [P] [US4] ユニットテスト `test/unit/web/settings/settings-revision.test.tsx`(jsdom)を書く。
  `visibilitychange` で `GET /api/settings` を呼び、
  `revision` が違うとき、下書きなしは読み直し、下書きありは選びを出すこと。定期の問い合わせをしないこと。赤を確認する
- [x] T024 [US4] `SettingsPage.tsx` に、版の比較と、読み直すか残すかの選びを実装する(T022、T023 を通す)。
  保存していない変更があるときだけ、ブラウザの離れる前の確認を出す(FR-015)

---

## Phase 7: User Story 5 - 担当者の対応表を直す (P2)

**Goal**: 対応表に1人足して保存できる。名前が重なるときは保存されない。

**Independent Test**: spec の US5。

- [x] T025 [P] [US5] E2E `test/e2e-web/edit-settings/edit-members-in-settings.spec.ts` を書く。1人足して保存すると、課題の画面の担当が同じ名前にまとまる。
  重なる名前は保存されず、その名前の横に理由が出る(FR-004)。赤を確認する。
  課題の画面の担当がまとまることは、課題の画面がまだないので、課題の画面の機能(013)の E2E で確かめる
- [x] T026 [US5] `src/web/settings/MembersTable.tsx` を実装する(T025 を通す)

---

## Phase 8: Polish と確かめ

- [x] T027 [P] キーボードだけで3つの表とタブを操作でき、入力欄に読み上げの名前が付き、タブが `role=tab` で伝わることを、ユニット(jsdom)で確かめる(FR-017)
- [x] T028 [P] 上限いっぱいの設定(各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字)が、検査を通って保存でき、読み戻せることを、
  ユニットで確かめる(`test/unit/config/settings-limits.test.ts`)。上限を超える入力は、保存されずに断られること(FR-016)。
  時間の目標は置かない(2026-12-26、利用者の判断。個人用で保存はまれなため。時間を測るテストは CI で揺れる)
- [x] T029 [P] トークンの値のダミー文字列を環境変数に渡し、`GET /api/env-presence` の応答と画面の文字に、1件も見つからないことを確かめる(SC-004)。
  SQLite のファイル、`GET` と `PUT /api/settings` の応答、ログは、011 の `test/unit/server/no-token-leak.test.ts` が確かめる。
  そこに `GET /api/env-presence` を足す
- [x] T030 品質ゲートをすべて通す([docs/品質.md](../../docs/品質.md))。型検査、ESLint、Prettier、Vitest、fast-check、カバレッジ、StrykerJS、
  Playwright、markdownlint-cli2、gitleaks。
  ゲートを通すために、検査を弱める変更はしない。
  手元では、型検査、ESLint、読み取り専用の検査、Prettier、Vitest、fast-check、カバレッジ、Playwright、markdownlint-cli2 を通した。
  StrykerJS(`src/core/`、`src/adapters/` が対象で、この機能は変えていない)、gitleaks、拡張機能の E2E、image は CI で確かめる
- [x] T032 Playwright の6つの E2E が通ったあと、同じ id の VS Code 拡張の E2E(`test/e2e/edit-settings/` の6つ)を消す。
  `test/e2e/run.mjs` の一覧に名前があれば外す。拡張機能の E2E の残り(`scenarios`、`legacy`、`guards`)が通ることを確かめる
- [x] T031 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## Dependencies & Execution Order

- Phase 1 は、011 のマージのあと。Phase 2 は Phase 1 のあと。
- Phase 2 の中: T002〜T007 は 011 で済み。T005a、T008、T010 は並行でき(赤を確認する)、それぞれ実装の前に置く。T011 は T009 のあと。
- US1(Phase 3)は Phase 2 のあと。US2〜US5 は、US1 の `SettingsPage.tsx`(T016)のあと。US2〜US5 の E2E は互いに独立で、並行できる。
- Phase 8 は、使うストーリーのあと。

## Notes

- Playwright の E2E は、011 の `playwright.config.ts` のとおり `test/e2e-web/` に置く(拡張機能の E2E の `test/e2e/` とは別)。
- 既存の VS Code 拡張の E2E(`test/e2e/edit-settings/` の同じ6つの id の `.test.ts`)は、Playwright の同名のテストができたら消す(T032)。
  拡張機能のコードと、`refuse-folder-save-when-untrusted`、`save-settings-to-the-folder`、`switch-the-save-target` の整理は、
  拡張機能を廃止する別の機能で行う(011 の Assumptions)。
- 設定の画面の中身が増えても、`PUT /api/settings` の入口は1つのまま。
