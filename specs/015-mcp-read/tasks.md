# Tasks: MCP で案件と課題を読む(mcp-read)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[research.md](research.md)、
[contracts/mcp-tools.md](contracts/mcp-tools.md)、[quickstart.md](quickstart.md)

**Tests**: テストを作る。constitution の原則 IV と [docs/品質.md](../../docs/品質.md) が求める。
ツールの入出力はユニット、ページ送りはプロパティ、3シナリオは Playwright と SDK のクライアントの E2E を1つずつ。名前はシナリオの id。

**Organization**: ユーザーストーリーごとに分ける。ツールと入出力の決まりの正本は [docs/MCP.md](../../docs/MCP.md)。ここでは繰り返さない。

**Gate**: 設計 PR #98 と #99 が plan.md の Design Feedback の2行を引き受ける。#98 はマージ済み、#99 は main との食い違いを直して
マージ待ち。この機能の PR は、#99 のマージのあとでマージする。実装中に `docs/` と constitution は書き換えない。
食い違いを見つけたら止めて人に聞く。製品のコードに、テストのための分岐は入れない。拡張機能のビルドとテストは壊さない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しないので並行できる
- **[Story]**: US1、US2(spec.md のユーザーストーリー)

## Phase 1: Setup

- [x] T001 `@modelcontextprotocol/sdk` 1.32.3 と `zod` 4.6.7 を足す(docs/技術スタック.md のバージョン)。`pnpm install --frozen-lockfile`、
  `pnpm run typecheck`、`pnpm run test` が通ること。`pnpm audit --prod` で既知の脆弱性がないことを確かめる
  (CI の sca は OSV-Scanner)
- [x] T002 `eslint.config.js` に、`src/mcp/**` から `adapters`、`db`、`server`、`extension`、`web`、`webview`、
  `storage` を import できない
  `no-restricted-imports` を足す。わざと禁じた import を書いた一時のファイルで、lint が落ちることを確かめてから消す(research R2)

- [x] T016 `vitest.config.ts` の網羅率の対象に `src/mcp/**` を足し、しきい値を行 85%、分岐 80% にする(docs/品質.md の表)

**Checkpoint**: SDK が使え、`src/mcp/` の境界が静的な検査で止まり、網羅率の対象に入る。

---

## Phase 2: Foundational

- [x] T003 [P] ユニットテスト `test/unit/mcp/cursor.test.ts` と、プロパティテスト `test/property/mcp-pages.property.test.ts`。
  `cursor` の作り方と読み方、壊れたもの、入力の違うもの、`generation` の変わったものを断ること、どんな件数でも全件が重なりなく1回ずつ出ること。赤を確認する
- [x] T004 `src/mcp/cursor.ts` を書く(T003 を通す)
- [x] T005 [P] ユニットテスト `test/unit/mcp/tasks.test.ts`。絞り込み(サービス、取得元、完了の有無、担当者、マイルストーン、タグ)が
  `src/core/search.ts` と同じ決まりであること、出力のタスクに `assigneeTip`、URL のクエリとフラグメント、トークン、CSV の場所が入らないこと、
  つながりはそのページに触れる組だけであること。赤を確認する
- [x] T006 `src/mcp/reader.ts` と `src/mcp/tasks.ts` を書く(T005 を通す)

**Checkpoint**: ページ送りと絞り込みと出力の形が、トランスポートなしで決まる。

---

## Phase 3: User Story 1 - AI が案件の課題を読む(Priority: P1)🎯 MVP

- [x] T007 [P] [US1] ユニットテスト `test/unit/mcp/server.test.ts`。SDK の `Client` と、メモリの中のトランスポートで、4つのツールの入出力、
  入力の上限(`limit` は1〜200、配列は20件、1件100文字、`service` と `source` を一緒に使えない)、`not-found` と `invalid-cursor`、
  `structuredContent` と文字列の JSON が同じであることを確かめる。赤を確認する
- [x] T008 [US1] `src/mcp/tools.ts` と `src/mcp/server.ts` を書く(T007 を通す)
- [x] T009 [P] [US1] ユニットテスト `test/unit/server/mcp-route.test.ts`。`/mcp` に、許していない Host か Origin の要求が来たら断ること、
  `application/json` でない `POST` を断ること、`GET` と `DELETE` を断ること、`initialize` と `tools/list` が通ることを確かめる。赤を確認する
- [x] T010 [US1] `src/mcp/http.ts` を書き、`src/server/app.ts` で、Host/Origin ガードと認証スロットのあとに `/mcp` を置き、
  `buildNav` と `buildBoard` で作った `McpReader` を渡す(T009 を通す)
- [x] T011 [P] [US1] E2E `test/e2e-web/read-with-mcp/read-project-tasks.spec.ts` と `filter-tasks-by-keywords.spec.ts`。
  画面の「更新」で控えを作り、SDK の `StreamableHTTPClientTransport` で `/mcp` を読む。画面と同じ課題が同じ並びで返り、
  取った時刻とエラーも返り、MCP を呼んでいる間に偽のサーバーへの要求が0件であること

**Checkpoint**: AI のクライアントが、画面と同じ課題を読め、担当者、マイルストーン、タグで絞れる。

---

## Phase 4: User Story 2 - AI からは設定を変えられない(Priority: P1)

- [x] T012 [US2] E2E `test/e2e-web/read-with-mcp/refuse-changing-settings.spec.ts`。ツールの一覧が4つの読み取りのツールだけで、
  一覧にないツールを呼ぶと断られ、MCP を呼ぶ前とあとで、設定(`GET /api/settings` の `revision` と中身)と控えが変わらないこと

---

## Phase 5: Polish と確かめ

- [x] T013 [P] README の使い方に、MCP のクライアントへの登録のしかた(`/mcp`、Streamable HTTP、stdio だけのクライアントは橋を使う)を足す。
  docs への説明はリンクで指す
- [x] T014 品質ゲートをすべて通す(docs/品質.md)。ゲートを通すために、検査を弱める変更はしない
- [x] T015 実装のあと、PR の前に、spec、plan、tasks とコードと docs の食い違いを `/speckit.analyze` の形で確かめる

---

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 Streamable HTTP、セッションなし | T008〜T011 |
| FR-002 4つの読み取りのツールだけ | T007、T008、T012 |
| FR-003 並び、`limit`、`cursor` | T003、T004、T007、T011 |
| FR-004 取った時刻とエラー | T005〜T008、T011 |
| FR-005 トークン、URL のクエリ、CSV の場所を出さない | T005、T006、T011 |
| FR-006 Host/Origin と認証スロット | T009、T010 |
| FR-007 import の境界 | T002 |
| docs/品質.md の網羅率 | T016 |
| FR-008 入力の検査 | T007、T008 |
| FR-009 担当者、マイルストーン、タグで絞る | T005、T006、T011 |
| SC-001 外へ通信しない、書かない | T011、T012 |
| SC-002 ページ送りのプロパティ | T003 |
| SC-003 3シナリオの E2E | T011、T012 |

## 依存と順序

- Phase 1 → Phase 2 → US1 → US2 → Polish。T004 は T003、T006 は T005 のあと。T008 は T004 と T006 のあと。T010 は T008 のあと。
- 同じファイル(`src/server/app.ts`、`eslint.config.js`、`package.json`)の変更は、順に行う。

## 実装の方針

- MVP は、Phase 1、2、US1。
- Phase ごとに、進捗と残りを報告する。

## Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | docs/品質.md は `src/mcp/` の網羅率を行 85%、分岐 80% と決めているが、`vitest.config.ts` の対象にない | T016 を足した |
| Low | StrykerJS の対象は `src/core/` と `src/adapters/` で、`src/mcp/` は入らない。docs/品質.md の対象の表と同じなので変えない | なし |
| Low | 設計 PR #99 は、#98 と同じ `docs/MCP.md` の隣の行を変えていて、main と食い違った。main を取り込んで直した(63ea3e9) | push 待ち |

Critical と High の指摘はない。spec の FR-001〜FR-009、SC-001〜SC-003 は、すべて上の表のタスクで受ける。
plan の Design Feedback の2行には、設計の PR(#98、#99)がある。

## Analyze(実装のあと、2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Low | research R4 は `outputSchema` を持つとしていたが、タスクの形を二重に持たないよう、持たないことにした | research.md を直した |
| Low | contracts の失敗の語に、`service` と `source` を一緒に渡したときの `invalid-input` がなかった | contracts/mcp-tools.md に足した |
| Low | docs/全体構成.md の図は `mcp` から `db` へ矢印を引いているが、実装は `server` が渡す読む口を通して読む。docs の「使えるのは `db` の読む関数、`core`、`config` だけ」の中に収まる | 変えない |
| Low | SC-001 の「設定と控えは1バイトも変わらない」は、E2E では設定の応答と課題の一覧と `generation` が同じことで確かめている | 変えない |

Critical、High、Medium の指摘はない。FR-001〜FR-009 と SC-001〜SC-003 は、上の表のタスクで受けた。
品質ゲート: format:check、lint、check:read-only、typecheck、test:coverage(1483件)、build、build:web、build:server、test:e2e:web(61本)が通った。
