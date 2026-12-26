# Tasks: コンテナで動く Web アプリの土台(container-web-foundation)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/http.md](contracts/http.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。
環境変数、設定の検査、Host と Origin の照合はユニットとプロパティ。DB は一時フォルダーの実 SQLite。ルートは `app.request()`。
画面の枠は jsdom と Playwright の E2E(名前は `foundation/<内容>`。spec の Q4)。イメージの確かめは CI の `image` ジョブ。
スクリプトや文書の中身を読むテストは作らない。

**Organization**: ユーザーストーリーごとに分ける。型と決まりの正本は [docs/](../../docs/README.md)。ここでは繰り返さない。

**Gate**: 設計 PR #75 が、plan.md の Design Feedback の1・2行目を、設計 PR #77 が3行目を引き受ける(どちらも pr-open)。
2つのマージが、この機能の PR のマージの前に要る。
実装中に `docs/` と constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
製品のコードに、テストのための分岐は入れない。既存の拡張機能のコードと、その E2E は壊さない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US5(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 `package.json` に依存を足し、版を固定する。実行時は `hono` 5.0.6、`@hono/node-server` 2.2.0、`better-sqlite3` 13.2.0、
  `preact` 11.3.0。
  開発は `vite` 8.4.6、`@preact/preset-vite` 2.10.6、`@types/better-sqlite3` 9.6.0。版は
  [docs/技術スタック.md](../../docs/技術スタック.md) のとおり。
  `pnpm install` で `pnpm-lock.yaml` を更新し、`pnpm install --frozen-lockfile` が終了コード0で通ること。`better-sqlite3`
  のビルドスクリプトは要らない(research R1)
- [x] T002 `tsconfig.json` に `"jsx": "react-jsx"` と `"jsxImportSource": "preact"` を足す(research R7)。
  `pnpm run typecheck` が終了コード0のまま通ること(既存の拡張機能の型が壊れない)
- [x] T003 [P] `vitest.config.ts` のカバレッジの対象に `src/db/**`、`src/server/**` を足す。しきい値は [docs/品質.md](../../docs/品質.md)
  の表(85 と 80)。
  jsdom を使うテストは、ファイルの先頭の `// @vitest-environment jsdom` で切り替える
- [x] T004 [P] `package.json` の scripts に `build:server`(esbuild で `src/server/index.ts` を `dist/server.mjs` へ。
  マイグレーションの SQL を `dist/migrations/` に写す。
  `--platform=node --format=esm`、`--external:better-sqlite3`)、
  `build:web`(`vite build`、出力は `dist/web/`)、`start`(`node dist/server.mjs`)を足す。既存の `build:extension`、
  `build:webview`、`package` は変えない

---

## Phase 2: Foundational(すべてのストーリーの前提)

**⚠ CRITICAL**: このフェーズが終わるまで、ストーリーの作業を始めない。

- [x] T005 [P] ユニットテスト `test/unit/config/server-env.test.ts`。`PORT`(1〜65535 の整数。既定 8080)、`BIND_HOST`(既定 `0.0.0.0`)、
  `TASK_DB_PATH`(絶対パス。既定 `/data/app.db`)を読み、不正な値は、変数の名前だけを示す結果にする(値は入れない。FR-012、FR-015)。赤を確認する
- [x] T006 `src/config/env.ts` に `readServerEnv(env)` を足す(T005 を通す)。`process.env` を読むのは、`env.ts` の既定の引数だけにする
  (既存の `lookupToken` と同じ。docs/セキュリティ.md)
- [x] T007 [P] ユニットテスト `test/unit/server/log.test.ts`。環境変数の既定のトークン3つと、渡された `tokenEnv` の名前の値(空は除く)が、
  出す前の文字列にあれば `***` になる。値が複数回出ても、すべて置き換わる。赤を確認する
- [x] T008 `src/server/log.ts` に、T007 を通すログの関数を書く(FR-007、research R12)
- [x] T009 [P] `src/core/messages.ts` に HTTP API の型を足す(`SettingsDocument`、`SettingsResponse`、`SettingsPutRequest`、
  `ConflictResponse`、`ValidationErrorResponse`、`ErrorResponse`。形は data-model.md の「型」)。拡張機能の既存の型は変えない
- [x] T010 [P] ユニットテスト `test/unit/db/migrate.test.ts`(一時フォルダーの実 SQLite)。空の DB に `0001_init.sql` が当たり、
  `schema_migrations` に記録される。
  もう一度当てても変わらない。持っている最大より新しい `version` の DB は、何も書かずに断る。1つのマイグレーションが途中で失敗したら、その分は何も残らない。赤を確認する
- [x] T011 `src/db/open.ts`(PRAGMA は `journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`。research R8)と
  `src/db/migrate.ts` を書く(T010 を通す。FR-006、FR-008、FR-009)
- [x] T012 `src/db/migrations/0001_init.sql` を書く(data-model.md のテーブルのとおり。`settings_meta` に `revision` 0 の1行を入れる。
  トークンの値の列は作らない。名前、キー、`url_prefix` に `UNIQUE` を置かない)
- [x] T013 [P] ユニットテスト `test/unit/config/settings-validate.test.ts`。[docs/データ構造.md](../../docs/データ構造.md#設定sqlite)
  の検査(URL の形、名前とキーの重なり、
  `key` の形、`credentials` の `urlPrefix` の重なり、`members` の `name` の重なり、各上限)で、落ちたもの全部を、`path` と `code` だけで返す。
  入力した文字列は結果に入れない。通る設定は何も変えずに返す。赤を確認する
- [x] T014 `src/config/settings-validate.ts` に、純粋な `validateSettings(input)` を書く(T013 を通す)。
  既存の `src/config/settings.ts` の `parseSource` と `parseCredentialRule` などを使い回し、ここで二重に書かない。VS Code の API は import しない
- [x] T015 [P] ユニットテスト `test/unit/db/settings.test.ts`(一時フォルダーの実 SQLite)。空の DB を読むと `revision` 0 の空の設定。
  保存すると6つを入れ直して `revision` が 1 増える。
  `position` の順が保たれる。`revision` が違えば何も書かずに衝突を返す。途中で失敗したら何も書かない。DB を直接書き換えて名前が重なったとき、読む側は上を残し、場所だけを通知する。赤を確認する
- [x] T016 `src/db/settings-read.ts` と `src/db/settings-write.ts` を書く(T015 を通す。読む関数と書く関数は別のファイルの export)
- [x] T017 [P] ユニットテスト `test/unit/server/guard.test.ts`。`Host` のホスト名が `127.0.0.1` か `localhost` のとき、どのポート番号でも通る。
  それ以外(`evil.example`、`127.0.0.1.evil.example`、`[::1]`、空)は 403。`Origin` があって、ホスト名が許可リストにない、読めない、`null` のときは 403。
  `Origin` がなければ通る。`POST` と `PUT` で `Content-Type` が `application/json` でないときは 415。断る本文に要求の値が入らない。赤を確認する
- [x] T018 `src/server/guard.ts`(research R5)と `src/server/auth.ts`(`allowAll`。すべて通す関数)を書く(T017 を通す。FR-010、FR-011)
- [x] T019 `src/server/app.ts` に Hono アプリを組む。処理の順は `/healthz` → ガード → `Content-Type` の検査 → 認証スロット → ルート。
  認証スロットは引数で差し替えられるようにし、DB と静的ファイルの場所も引数で受ける。応答のヘッダー(`Cache-Control`、`X-Content-Type-Options`)は contracts/http.md のとおり

**Checkpoint**: 環境変数、DB、設定の検査、画面とルート抜きの Hono アプリの骨ができた。ストーリーを始められる。

---

## Phase 3: User Story 1 - コンテナを起動して、ブラウザで開く(Priority: P1)🎯 MVP

**Goal**: イメージをビルドして起動し、ブラウザで画面の枠が出て、`/healthz` が成功する(FR-001〜FR-005、FR-013、FR-016)。

**Independent Test**: [quickstart.md](quickstart.md) の1。`image` ジョブが、ビルド、起動、`/healthz`、非 root を確かめる。

- [x] T020 [P] [US1] ユニットテスト `test/unit/server/routes-health-static.test.ts`(`app.request()`)。`/healthz` は 200
  で本文がなく、許可リストにない `Host` でも 200。
  `/` は `index.html`。ファイルのない `GET /nothing` も `index.html`。知らない `/api/x` は 404 で `{ "error": "not-found" }`。
  応答のヘッダーが contracts/http.md のとおり。赤を確認する
- [x] T021 [US1] `src/server/routes/health.ts` と `src/server/routes/static.ts` を書く(T020 を通す。research R6。FR-003、FR-004)
- [x] T022 [P] [US1] ユニットテスト `test/unit/web/app.test.tsx`(jsdom)。左にナビゲーションがあり、案件がないことを伝える文が出る。
  知らない経路では「見つかりません」が出る。文字は HTML として解釈されない。赤を確認する
- [x] T023 [US1] `src/web/index.html`、`main.tsx`、`App.tsx`、`NotFound.tsx` と `vite.config.ts` を書く(T022 を通す。FR-003)。
  `pnpm run build:web` が `dist/web/` を作ること
- [x] T024 [US1] `src/server/main.ts`(論理)と `src/server/index.ts`(実際の listen と信号だけの入口)を書く。
  `readServerEnv` → DB を開く → マイグレーション →
  `serve` で `BIND_HOST` と `PORT` に listen する。
  起動の間に外部サービスへ通信しない(FR-005)。失敗したら、原因の変数名か理由を出して、終了コード 1 で終わる(FR-015)
- [x] T025 [P] [US1] `Dockerfile` と `.dockerignore` を書く(research R2、R9〜R11)。ビルドの段で `pnpm install
  --frozen-lockfile`、`build:server`、`build:web`。
  実行の段は `node:26-slim`(digest で固定。実装の日に Docker Hub で確かめる)で、本番の依存だけを入れ、`dist/` と `src/db/migrations/` を写す。
  `/data` を作って `node` の所有にし、`USER node`、`HEALTHCHECK`、`EXPOSE 8080`、`CMD ["node", "dist/server.mjs"]`。
  実行の段にビルドの道具を入れない(FR-013、FR-016)
- [x] T026 [US1] `.github/workflows/ci.yml` に `image` ジョブを足す。hadolint(版を固定)、`docker build`、`docker run` で起動、
  `/healthz` が成功するまで待つ、
  `docker exec` で `id -u` が 0 でないこと、`docker stop` が 10 秒以内に終わり終了コードが 0 であること。
  ボリュームを付け直した2回目の起動で、保存した設定が残ること(docs/品質.md の `image` の行)。push はしない。
  検査はワークフローの `run` に書き、自前のシェルのファイルは作らない。`actionlint` を通す
- [x] T027 [US1] 手元で [quickstart.md](quickstart.md) の1を実行し、ブラウザで画面の枠が出て `healthy` になることを確かめる(Colima を確認してから)
- [x] T050 [P] [US1] `package.json` の devDependencies に `@playwright/test` 1.66.1 を足し、`playwright.config.ts` を書く。
  `webServer` は `node dist/server.mjs` で、`PORT` は空きポート、`TASK_DB_PATH` は一時フォルダー、
  `BIND_HOST` は `127.0.0.1`。ブラウザは Chromium だけ。
  scripts に `test:e2e:web`(`playwright test`)を足す。既存の `test:e2e`(拡張機能)は変えない。テストの置き場は `test/e2e-web/`
- [x] T051 [US1] E2E `test/e2e-web/foundation/open-the-shell.spec.ts`。名前は `foundation/open-the-shell`。
  `127.0.0.1` と `localhost` のどちらで開いても、ナビゲーションと、案件がないことを伝える文が出る。外向きの通信が0件(`page.route` で数える)。T050 と T021、T023 のあとに通す
- [x] T052 [P] [US1] E2E `test/e2e-web/foundation/show-not-found.spec.ts`。名前は `foundation/show-not-found`。
  知らない経路を開くと、画面の枠の中で「見つかりません」が出る。ナビゲーションは残る
- [x] T053 [US1] `.github/workflows/ci.yml` の `e2e` ジョブに、`pnpm run build`、Playwright の Chromium の準備(キャッシュあり)、
  `pnpm run test:e2e:web` を足す。
  失敗したときのスクリーンショットとトレースを、既存の成果物の記録と同じ形で残す。`actionlint` を通す。T026 と同じファイルなので、順に行う
- [x] T049 [P] [US1] ユニットテスト `test/unit/server/no-outbound.test.ts`。`fetch` と `node:http` の外向きの呼び出しを数える。
  `main` の起動(作り物の `listen`)と、`app.request()` での `/`、`/healthz`、`/api/settings` の読み出しの間に、1回も起きないこと(FR-005、SC-005)。
  通信する処理がまだないので、最初から通る。外向きの経路が増えたら落ちる歯止めにする

**Checkpoint**: コンテナを起動して、ブラウザで枠が出る。MVP として動く。

---

## Phase 4: User Story 2 - 設定がコンテナを作り直しても残る(Priority: P1)

**Goal**: 設定を保存して、ボリュームをつないだままコンテナを作り直しても読み戻せる。トークンはどこにも書かれない(FR-006、FR-007)。

**Independent Test**: [quickstart.md](quickstart.md) の2。

- [x] T028 [P] [US2] ユニットテスト `test/unit/server/routes-settings.test.ts`(`app.request()` と一時 DB)。
  `GET` は 200 で `revision` 0 の空の設定。
  `PUT` は 200 で `revision` が 1 増える。`revision` 違いは 409 で `{ revision }` だけ(中身の検査もしない)。検査で落ちると 422 で落ちたもの全部。
  `Content-Type` が違えば 415。保存の前後で、落ちたときは何も変わらない。赤を確認する
- [x] T029 [US2] `src/server/routes/settings.ts` を書く(T028 を通す)。
  `src/config/settings-validate.ts` と `src/db/settings-*.ts` を使う。応答の形は docs/画面構成.md のとおり
- [x] T030 [P] [US2] ユニットテスト `test/unit/db/persistence.test.ts`(一時フォルダーの実 SQLite)。保存したあと、DB を閉じて開き直しても、同じ設定が読み戻せる。
  空のフォルダーで初めて起動すると、`app.db` ができて空の設定になる(US2 の2)。T016 の実装で通る確認で、開き直しと空のフォルダーの起動だけを足す
- [x] T031 [P] [US2] ユニットテスト `test/unit/server/no-token-leak.test.ts`。環境変数にトークンの値を入れ、保存、読み出し、エラーを起こしたあとで、
  DB のファイル、応答の本文、出したログのどこにも、その値がない(FR-007、SC-004)。値は、固定のダミーの文字列にする
- [x] T032 [P] [US2] プロパティテスト `test/property/settings-roundtrip.property.test.ts`。検査を通る設定は、保存して読み戻すと同じ中身になる。
  同じ設定を2回保存しても、`revision` 以外は変わらない。落ちる設定は、保存の前後で DB が変わらない(docs/品質.md の「設定の保存」「保存の検査」)
- [x] T033 [US2] 手元で [quickstart.md](quickstart.md) の2を実行する(`docker rm -f` のあと同じボリュームで起動し直し、保存した案件が読み戻せること)

---

## Phase 5: User Story 3 - 同じホストの外からは使えない(Priority: P1)

**Goal**: 許可リストにない `Host` と `Origin` は断られ、設定は変わらない。許可した宛先は、どのポート番号でも通る(FR-010)。

**Independent Test**: [quickstart.md](quickstart.md) の3。

- [x] T034 [P] [US3] プロパティテスト `test/property/guard.property.test.ts`。ホスト名が `127.0.0.1` と `localhost` 以外のどんな `Host`
  も 403。
  どんな `Origin`(ホスト名が許可リストにない、読めない、`null`)も 403。許可リストの2つは、どんなポート番号でも通る(docs/品質.md の「Host と Origin」。SC-003)
- [x] T035 [US3] ルートごとのテスト `test/unit/server/routes-guard.test.ts`(`app.request()`)。
  `GET /api/settings` と `PUT /api/settings` と静的ファイルが、
  許可リストにない `Host` と `Origin` で 403 になる。403 のあとで、設定が変わっていない。`/healthz` だけが対象外
- [x] T036 [US3] 手元で [quickstart.md](quickstart.md) の3を実行する(`-p 127.0.0.1:9090:8080` の起動を含む)

---

## Phase 6: User Story 4 - 将来の認証を足せる作りになっている(Priority: P2)

**Goal**: 認証の場所を差し替えるだけで、画面と API のすべての入口を止められる(FR-011)。

**Independent Test**: 認証の場所を、すべて断るものに差し替えたテスト。

- [x] T037 [P] [US4] ユニットテスト `test/unit/server/auth-slot.test.ts`(`app.request()`)。`app.ts` に、すべて断る認証を渡したとき、
  `/`、`/assets/x`、`/api/settings`(`GET` と `PUT`)、知らない `/api/x` がすべて断られ、`/healthz` は成功する。
  断られたとき、設定は変わっていない。`allowAll` のときは、いままでどおり通る
- [x] T038 [US4] `src/server/app.ts` が、認証スロットを、すべてのルートの前(ガードのあと)に1回だけ置いていることを、T037 が通ることで確かめる。
  通らなければ T019 を直す(ルートごとに認証を書かない)

---

## Phase 7: User Story 5 - 古い版のアプリでデータを壊さない(Priority: P2)

**Goal**: アプリより新しい版の保存先では、何も書かずに起動を断る。止めるときは安全に閉じる(FR-008、FR-014)。

**Independent Test**: アプリより新しい版の DB で起動を試す。

- [x] T039 [P] [US5] ユニットテスト `test/unit/server/main.test.ts`。`main` を、注入した環境変数と作り物の `listen` で動かす。
  アプリより新しい版の DB のとき、`listen` を呼ばず、DB のファイルが1バイトも変わらず、理由が出て、終了コード 1 になる(SC-006)。
  書けない保存先と不正な環境変数のときも、変数の名前か理由が出て終了コード 1(FR-015)。赤を確認する
- [x] T040 [US5] `src/server/main.ts` を T039 に合わせる。起動の前に `migrate` が断れば、listen しない
- [x] T041 [P] [US5] ユニットテスト `test/unit/server/shutdown.test.ts`。停止の手順が、この順に1回ずつ呼ばれて、終了コード 0 になる。
  手順は、`server.close()`、`PRAGMA wal_checkpoint(TRUNCATE)`、`db.close()`。10 秒たっても閉じなければ終了コード 1。信号が2回来ても、手順は1回だけ。赤を確認する
- [x] T042 [US5] `src/server/shutdown.ts` を書き、`main.ts` で `SIGTERM` と `SIGINT` に結ぶ(research R4。T041 を通す。FR-014)
- [x] T043 [US5] 手元で [quickstart.md](quickstart.md) の4と5を確かめる(`docker stop` が 10 秒以内で終了コード 0)

---

## Phase 8: Polish と横断の確認

- [ ] T044 [P] `docs/品質.md` の13の検査(フォーマット、リント、読み取り専用の検査、型検査、Markdown、ユニットとプロパティとカバレッジ、
  ミューテーション、E2E、秘密情報、ワークフロー、SCA、SAST、`image`)が、手元で通ること。
  ミューテーションは、`src/core/`、`src/adapters/` が対象で、この機能は変えないので、しきい値を保つこと
- [x] T045 [P] ESLint の `check:read-only`(読み取り専用の検査)が、`src/server/` と `src/db/` でも通ること。外部サービスへの書き込みの呼び出しはない
- [ ] T046 既存の拡張機能のビルドとテストが、変更前と同じ結果であること(`pnpm run build`、`pnpm run test`、`pnpm run test:e2e`)
- [ ] T047 `/speckit.analyze` の形で、spec、plan、tasks、コード、docs の食い違いを確かめる。食い違いは、設計の PR を先に直す
- [ ] T048 PR の本文に `Depends on #75` を書く。PR の本文に、AWS のアカウント ID と ARN を書かない

---

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 1コンテナ1プロセス | T019、T024、T025 |
| FR-002 手元でビルド | T025、T026、T027 |
| FR-003 画面の枠 | T020〜T023、T050〜T053 |
| FR-004 生存の確認 | T020、T021、T026 |
| FR-005 起動で通信しない | T024、T049、T027 |
| FR-006 設定を残す | T010〜T012、T015、T016、T028〜T030、T033 |
| FR-007 トークンを書かない | T007、T008、T012、T031 |
| FR-008 新しい版を断る | T010、T011、T039、T040 |
| FR-009 古い版を上げる | T010、T011 |
| FR-010 Host と Origin | T017、T018、T034、T035 |
| FR-011 認証の場所 | T018、T019、T037、T038 |
| FR-012 待ち受けの環境変数 | T005、T006 |
| FR-013 非 root | T025、T026 |
| FR-014 停止の手順 | T041〜T043 |
| FR-015 不正な設定で断る | T005、T006、T039、T040 |
| FR-016 実行の段に道具を入れない | T025 |
| FR-017 設定の入口と保存の決まり | T013〜T016、T028、T029、T032 |

## 依存と順序

- Phase 1 → Phase 2 → ストーリー。Phase 2 のあとは、US1〜US5 が互いに独立。US1 の `main.ts`(T024)は、US5 の T040 で直す。
- 各ストーリーの中は、テスト(赤を確認)→ 実装 → 手元の確認の順。
- [P] のタスクは、別のファイルで並行できる。同じファイル(`app.ts`、`main.ts`、`ci.yml`)の変更は、順に行う。

## 実装の方針

- MVP は、Phase 1、Phase 2、US1。ここで止めて、コンテナを起動して画面の枠を確かめる。
- そのあと、US2、US3、US4、US5 の順に足す。
