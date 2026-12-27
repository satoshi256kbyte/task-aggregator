# Tasks: Web の CSP ヘッダー(csp-header)

**Input**: [plan.md](plan.md)、[spec.md](spec.md)、[data-model.md](data-model.md)、[contracts/csp-header.md](contracts/csp-header.md)、[quickstart.md](quickstart.md)

**Tests**: ユニットで HTML ヘッダー値とガント属性を確認し、Playwright E2E で課題の3つの見せ方と設定の CSP 違反なしを確認する。

## Phase 1: Setup

- [x] T001 `specs/017-csp-header/` の仕様、計画、調査、契約、検証手順を読み、実装対象を確認する

## Phase 2: Foundational

- [x] T002 [P] `test/unit/server/routes-health-static.test.ts` に HTML 応答の
  Content-Security-Policy 値と、API・healthz・アセットが対象外であることのテストを書く。赤を確認する
- [x] T003 [P] `test/unit/web/board/gantt-view.test.tsx` の動的位置の期待値を `style` から
  `data-left`、`data-width`、`data-right` へ変更し、style 属性がないことを確認するテストを書く。赤を確認する
- [x] T004 [P] `test/e2e-web/csp-header/board-views-have-no-violations.spec.ts` と
  `settings-have-no-violations.spec.ts` に、ブラウザーの CSP 違反を集めるテストを書く。
  課題のガント、一覧、バーンダウンと設定を対象にする。赤を確認する

## Phase 3: User Story 1 - Web の HTML をブラウザーが安全に読み込める(Priority: P1)

- [x] T005 `src/server/app.ts` に HTML 応答だけへ `default-src 'none'; script-src 'self'; style-src 'self';
  style-src-attr 'none'; img-src 'self'; connect-src 'self'` を付ける
- [x] T006 `src/web/board/GanttView.tsx` のガントの棒、遅れ表示、今日の線から inline `style` 属性を除き、
  0〜100 に丸めた位置を `data-left`、`data-width`、`data-right` へ渡す
- [x] T007 `src/web/styles.css` に typed `attr()` を使った `data-left`、`data-width`、`data-right` の位置指定を追加する
- [x] T008 [US1] `test/unit/server/routes-health-static.test.ts`、`test/unit/web/board/gantt-view.test.tsx`、
  `test/e2e-web/csp-header/*.spec.ts` を通し、HTML の CSP と4画面経路の CSP 違反なしを確認する

## Phase 4: Polish と確かめ

- [x] T009 [P] `specs/017-csp-header/spec.md`、`plan.md`、`tasks.md` とコードの対応を `/speckit.analyze` の形式で確認し、Critical と High の指摘がないことを記録する
- [ ] T010 品質ゲートを通し、失敗時は原因を直して再実行する。検査を弱める変更はしない
- [x] T011 `feature-pr-csp-header.md` に日本語の PR 本文を作り、変更ファイル、テスト結果、Clarifications、Analyze の結果、スクリーンショット不要の理由を書く

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 HTML 応答への CSP | T002、T005、T008 |
| FR-002 インライン script/style なし | T004、T006、T007、T008 |
| FR-003 ガントの style 属性なし | T003、T006、T007、T008 |
| FR-004 API 等の既存挙動 | T002、T005、T008 |
| FR-005 ヘッダーのユニットテスト | T002、T008 |
| FR-006 CSP 違反なし E2E | T004、T008 |
| SC-001 ヘッダー値 | T002、T005 |
| SC-002 4画面経路の違反0件 | T004、T008 |
| SC-003 動的属性と位置 | T003、T006、T007 |
| SC-004 既存テスト | T008、T010 |

## 依存と順序

- T002〜T004 は独立して先に書く。T005〜T007 はそれぞれ対応するテストの赤を確認してから実装する。
- T005〜T007 のあとに T008、T009、T010、T011 を順に行う。
- 同じファイルへの変更は同時に行わない。

## 実装の方針

- MVP は T002〜T008。HTML の CSP と画面経路の検証を先に完成させる。
- 新しい依存、ヘッダー生成の抽象化、画面用のテスト分岐は追加しない。

## Analyze(2026-12-27)

Critical と High の指摘はない。FR-001〜FR-006 と SC-001〜SC-004 は、T002〜T008 と
既存品質ゲートで対応している。T001〜T009、T011 は完了した。

T010 の `pnpm run test:e2e` は、既存の VS Code 拡張機能 E2E の担当者一覧シナリオで
`ElementNotInteractableError` が発生した。短い一時パスで再実行しても同じ既存シナリオが失敗したため、
今回の変更対象外の既知の残課題として記録する。Web E2E は63件すべて通った。
