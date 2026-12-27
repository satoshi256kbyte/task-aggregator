# Tasks: VS Code 拡張機能をやめる(retire-extension)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[research.md](research.md)

**Tests**: 名寄せの3シナリオを Playwright の E2E に移す。名前はシナリオの id。ほかは消すだけなので、既存の品質ゲートで確かめる。

**Organization**: ユーザーストーリーごとに分ける。消すものの正本は [docs/技術スタック.md](../../docs/技術スタック.md) の「廃止するもの」。

**Gate**: Design Feedback の表は None だけ。実装中に `docs/` と constitution は書き換えない。食い違いを見つけたら止めて人に聞く。
Web アプリと MCP の振る舞いは変えない。品質ゲートを通すために、検査を弱める変更はしない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1〜US3(spec.md のユーザーストーリー)

## Phase 1: User Story 2 - 名寄せのシナリオを Web で確かめる(Priority: P1)

拡張機能の E2E を消す前に、移す。

- [x] T001 [P] [US2] E2E `test/e2e-web/match-assignees/match-by-member-table.spec.ts`、`match-by-similar-name.spec.ts`、
  `keep-unmatched-assignees-apart.spec.ts`。拡張機能の E2E(`test/e2e/match-assignees/`)と docs/機能-担当者の名寄せ.md のシナリオを見て、
  同じことを Web の画面で確かめる。担当者の対応表は `PUT /api/settings` の `members` で入れる

- [x] T013 [P] [US2] ユニットテスト `test/unit/server/routes-assignees.test.ts`。`GET /api/assignees` が、全案件の控えの課題(課題の id で1件)と
  対応表の人から、`listPeople` の順で、人ごとの表示名、元の表記とサービス、自動の組の印を返すこと。外へ通信しないこと。赤を確認する
- [x] T014 [US2] `src/core/messages.ts` に応答の型を足し、`src/server/routes/assignees.ts` を書いて `/api/assignees` に置く(T013 を通す)
- [x] T015 [US2] 設定の画面の「担当者の対応表」のタブに、「いまの名寄せ」の一覧を足す(research R6)。0件のときは「名寄せする担当者がいません」。
  対応表を保存したら、描き直す。jsdom のテストを先に書く。T001 の `match-by-similar-name` の E2E で、自動でまとめた組の印を確かめる

**Checkpoint**: 製品の記述のすべてのシナリオの id に、Web の E2E がある。担当者の名寄せを Web の画面で確かめられる。

---

## Phase 2: User Story 3 - 拡張機能のない構成にする(Priority: P2)

- [x] T002 [US3] `src/extension/`、`src/webview/`、`src/storage/`、`src/core/quick-pick-text.ts` と、それらのユニットテスト
  (`test/unit/settings-controller`、`webview-*`、`cache`、`open-task`、`quick-pick-text`)を消す
- [x] T003 [US3] 消したあと、使われなくなった export と、拡張機能だけが使う関数(`src/config/settings.ts` の `settings.json` を読む部分など)を探して消す。
  Web アプリと MCP が使うものは残す。`pnpm run typecheck` と `pnpm run test` が通ること
- [x] T004 [US3] `test/e2e/`(ExTester)を消す
- [x] T005 [US3] `package.json` から、拡張機能の項目(`engines.vscode`、`main`、`activationEvents`、`capabilities`、`contributes`、`categories`、
  `publisher`、`displayName`)と、`build:extension`、`build:webview`、`package` のスクリプトと、`@types/vscode`、`@vscode/vsce`、
  `vscode-extension-tester` などの依存を外す。`build` をサーバーと画面のビルドに、`test:e2e:web` を `test:e2e` にする(research R2)。
  `pnpm install --frozen-lockfile` が通ること
- [x] T006 [US3] `.github/workflows/release.yml` を消し、`ci.yml` から拡張機能の E2E のジョブ(`xvfb-run`、`.vsix`)を外す。
  Web の E2E のジョブは、docs/品質.md の表(`e2e` のジョブで `pnpm run build` と `pnpm run test:e2e`)に合わせる。`actionlint` が通ること
- [x] T007 [US3] `vitest.config.ts`、`stryker.config.json`、ESLint の設定、`.gitignore`、`.vscodeignore`、`tsconfig.json` などから、
  拡張機能だけのための項目を外す。`media/icon.svg` を消す(`media/icons/` は残す)。検査の対象は弱めない

**Checkpoint**: リポジトリに `vscode` の API、`.vsix`、ExTester がない。

---

## Phase 3: User Story 1 - 使う人が Web アプリだけで使える(Priority: P1)

- [x] T008 [US1] README を、コンテナの起動、設定の画面、課題の画面、MCP の使い方にする。拡張機能の入れ方と `.vsix` の取り方を外し、
  拡張機能を使っていた人の移り方(拡張機能を消す、Web アプリで設定を入れ直す、全部の案件を取り直す)を書く(research R4)。docs へはリンクで指す
- [x] T009 [US1] CONTRIBUTING を、拡張機能のない開発のしかた(品質ゲートのコマンド、E2E、スクリーンショット)にする

---

## Phase 4: Polish と確かめ

- [x] T010 リポジトリ全体で、`vscode`、`vsix`、`vsce`、`ExTester`、`拡張機能` を検索し、残りが過去の Spec(`specs/001`〜`015`)と
  docs/技術スタック.md の「廃止するもの」だけであることを確かめる
- [x] T011 品質ゲートをすべて通す(docs/品質.md)。ゲートを通すために、検査を弱める変更はしない
- [x] T012 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 拡張機能のコード、ビルド、配布を持たない | T002〜T007 |
| FR-002 使い回すものを残す | T003、T011 |
| FR-003 拡張機能の E2E にしかないシナリオを Web で確かめる | T001 |
| FR-004 README と CONTRIBUTING | T008、T009 |
| FR-005 CI から拡張機能の E2E と配布をなくす | T006 |
| FR-006 担当者の名寄せを見る | T013〜T015、T001 |
| SC-001 `vscode` の API と依存がない | T005、T010 |
| SC-002 すべてのシナリオに Web の E2E | T001 |
| SC-003 品質ゲートが通る | T011 |

## 依存と順序

- T001 を最初に行う(拡張機能の E2E を消す前に移す)。T002 → T003。T004 は T001 のあと。T005 は T002 と T004 のあと。T006 は T005 のあと。
- 同じファイル(`package.json`、`ci.yml`)の変更は、順に行う。

## Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| High | docs/画面構成.md の「担当者の名寄せを見る」(`GET /api/assignees`)が、拡張機能のコマンドにしかない。拡張機能を消すと、`match-by-similar-name` の「自動でまとめた組は、画面で一覧にして確かめられる」を満たせない | FR-006 と T013〜T015 を足した。置き場所は research R6 |
| Low | docs/全体構成.md の `src/web/` の行は「main の VS Code の Webview を部品に書き直し」と書いている。書き直しの経緯としては正しいが、拡張機能を消すと main に Webview はなくなる | 変えない(経緯の記述)。気になるなら、別の設計の PR で直す |
| Low | docs/画面構成.md は、アイコンの出どころについて「以前使った codicon は VS Code のアイコン」と書いている。Spec 014 で、`media/icons/NOTICE.md` のとおり使っている | 変えない |

High の1件は、タスクを足して解いた。Critical と Medium の指摘はない。
FR-001〜FR-006 と SC-001〜SC-003 は、上の表のタスクで受ける。plan の Design Feedback は None だけ。

## 実装のあとの Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Low | T010 の検索で、`webview/index.html` と `webview/settings.html`(拡張機能の画面の HTML)、`pnpm-workspace.yaml` の `@vscode/vsce-sign`、4つのソースのコメントが残っていた | 消すか、Web アプリの記述に直した |
| Low | 「いまの名寄せ」の一覧は画面を変えるが、PR に貼るスクリーンショットに設定の「担当者の対応表」のタブがなかった | `test/e2e-web/screenshots/screens.spec.ts` に足した |

検索の残りは、過去の Spec、docs/技術スタック.md の「廃止するもの」、README の「VS Code の拡張機能から移る」、
`media/icons/NOTICE.md`(codicon の使用許諾)、`.kiro/` だけである。
製品の記述のシナリオの id 57件は、すべて Web の E2E にある(SC-002)。
品質ゲートは、format:check、lint、check:read-only、typecheck、test:coverage(1232件)、build、test:e2e(64件)、
markdownlint がすべて通った(SC-003)。Critical、High、Medium の指摘はない。
