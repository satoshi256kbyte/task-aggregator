---

description: "全部の案件をナビゲーションから取り直す実装タスク"
---

# Tasks: 全部の案件をナビゲーションから取り直す

**Input**: Design documents from `/specs/019-refetch-all-in-nav/`

**Prerequisites**: plan.md、spec.md、research.md、data-model.md、contracts/refetch-dialog.md、設計 PR の承認とマージ

**Tests**: 仕様でユニットテストと E2E テストを必須としている。テストは実装より先に書き、赤になることを確認する。

**Organization**: ユーザーストーリーごとに分ける。既存の `src/server/sync/refetch.ts` の処理は再利用し、取り直しの実行ロジックは変更しない。

## Phase 1: Setup

**目的**: 製品の記述と画面構成の承認を実装開始の前提にする。

- [x] T001 設計ブランチ `design/refetch-all-in-nav` の設計コミット `b475204` が人の承認を得たため、
  feature/refetch-all-in-nav の実装を開始する

## Phase 2: Foundational

**目的**: 対象集計とダイアログの契約を、実装前の失敗テストで固定する。

- [x] T002 [P] `test/unit/server/board.test.ts` と `test/unit/server/routes-state.test.ts` に、全案件の取得元を
  `source.key` で重複除去し、API を Backlog、GitHub、GitLab のサービス別、CSV を別件数で返し、CSV のパスを応答へ含めない
  テストを書く。テストが実装前に失敗することを確認する
- [x] T003 [P] `test/unit/web/app.test.tsx` に、共通操作が `.project-list` の外にあり、課題の画面の上の帯に全件取り直しボタンがなく、
  件数と CSV の説明を持つ `role="dialog"` を開くテストを書く。テストが実装前に失敗することを確認する
- [x] T004 [P] `test/unit/web/refetch-dialog.test.tsx` に、起点へのフォーカス復帰、開いた直後の「やめる」へのフォーカス、Escape、
  Tab と Shift+Tab の循環、取消し時に `BoardApi.refetch` を呼ばないことのテストを書く。テストが実装前に失敗することを確認する
- [x] T005 [P] `test/e2e-web/refetch-all-tasks/refetch-from-navigation.spec.ts` に、ナビゲーション起点、対象内訳、
  「取り直す」のバックグラウンド実行を確認する E2E を書き、既存の偽外部サービスを使う。テストが実装前に失敗することを確認する

**Checkpoint**: 設計文書の承認を満たし、対象集計、共通操作、確認ダイアログ、取消し、起点の E2E が実装前の失敗テストになっている。

---

## Phase 3: User Story 1 - ナビゲーションから対象を確認して全部取り直す (Priority: P1) 🎯 MVP

**Goal**: 左ナビゲーションの共通操作から対象を確認し、確認後だけ既存の全部取り直しを裏で始める。

**Independent Test**: API と Backlog CSV の取得元がある状態で共通操作を押し、サービス別件数、CSV の件数と説明を確認して
「取り直す」を選ぶ。`/api/refetch` が1回始まり、既存の処理中表示と課題の更新が成立する。

### Implementation

- [x] T006 [US1] `src/core/messages.ts` に `RefetchSummary` と `NavResponse.refetch` の型を追加し、
  `backlog`、`github`、`gitlab`、`csv` を0以上の整数として表す。型変更に合わせて、既存の
  `test/unit/web/board/*.test.tsx` と `test/unit/server/routes-state.test.ts` のナビゲーション応答の作り物へ空の概要を足す
- [x] T007 [US1] `src/server/board.ts` のナビゲーション構築で、全案件の `ResolvedSource` を `source.key` で重複除去し、
  `csv` の有無で分類して `RefetchSummary` を作る。CSV の絶対パスを応答へ渡さない
- [x] T008 [US1] `src/web/RefetchDialog.tsx` を追加し、対象概要をサービス別と CSV 別に表示する。
  `role="dialog"`、`aria-modal`、`aria-labelledby`、`aria-describedby`、CSV のファイルを読み直すだけという説明を実装する
- [x] T009 [US1] `src/web/App.tsx` にナビゲーションの木とは別の共通操作領域と `RefetchDialog` を組み込み、
  「取り直す」のときだけ `BoardApi.refetch` を呼ぶ。取り直し中の状態を課題の画面と共有し、別案件や未選択画面でも操作を二重起動しない
- [x] T010 [US1] `src/web/board/BoardPage.tsx` から全件取り直しボタンと専用の起動経路を外し、更新、処理中表示、
  終了後の描き直し確認、既存の取得元失敗時の控え保持を維持する
- [x] T011 [US1] `test/e2e-web/refetch-all-tasks/refetch-every-task.spec.ts`、
  `test/e2e-web/refetch-all-tasks/refetch-in-background.spec.ts`、
  `test/e2e-web/refetch-all-tasks/refetch-in-several-rounds.spec.ts`、
  `test/e2e-web/refetch-all-tasks/keep-tasks-when-a-refetch-fails.spec.ts` の起点をナビゲーションへ変更し、
  確認後に既存シナリオが通ることを確かめる

**Checkpoint**: US1 の対象説明、確認後の起動、既存のバックグラウンド処理が独立して動く。

---

## Phase 4: User Story 2 - 取り直しを取り消し、安全に操作する (Priority: P1)

**Goal**: 取消しとキーボード操作で、意図しない外部要求を完全に防ぐ。

**Independent Test**: ダイアログをキーボードで開き、Escape または「やめる」を選ぶ。
`/api/refetch` と偽外部サービスへの要求が0件で、フォーカスが起点へ戻ることを確認する。

### Tests

- [x] T012 [P] [US2] `test/unit/web/refetch-dialog.test.tsx` に、ダイアログ内で Tab と Shift+Tab が循環し、
  Escape と「やめる」が同じ取消し経路になり、背景のボタンへフォーカスを出さない回帰テストを追加する
- [x] T013 [P] [US2] `test/e2e-web/refetch-all-tasks/cancel-refetch.spec.ts` に、取消しと Escape の両方で
  `/api/refetch` と偽外部サービスへの要求が0件であること、ダイアログが閉じて起点へフォーカスが戻ることを追加する

### 実装(取消しとフォーカス)

- [x] T014 [US2] `src/web/RefetchDialog.tsx` に、開いた直後は「やめる」へフォーカスし、Escape で閉じ、閉じたら起点へ戻す処理を追加する。
  Tab と Shift+Tab の移動範囲をダイアログ内に限定し、標準の `confirm` と `alertdialog` は使わない
- [x] T015 [US2] `src/web/App.tsx` と `src/web/RefetchDialog.tsx` の開始失敗・競合処理を確認し、
  `busy` または `failed` のときは既存の開始失敗の扱いにし、取消しで API 呼び出しが発生しないことを保証する

**Checkpoint**: US1 と US2 が独立して成立し、取消し時の外部要求0件とキーボード操作が固定される。

---

## Phase 5: User Story 3 - ナビゲーションの将来の折りたたみでも操作を失わない (Priority: P2)

**Goal**: 案件の木の変更や将来の折りたたみで、全案件操作の場所とアクセシブルな名前を失わない。

**Independent Test**: 共通操作が案件の木の外にあり、ナビゲーションの表示状態に依存せず、
「全部の案件を取り直す」のアクセシブルな名前とツールチップを持つことを画面の構造テストで確認する。

- [x] T016 [P] [US3] `test/unit/web/app.test.tsx` に、共通操作が案件の木の外にあり、
  折りたたみ時の表示変更でも `aria-label="全部の案件を取り直す"` とツールチップを維持できる構造契約を追加する
- [x] T017 [US3] `src/web/App.tsx` と `src/web/styles.css` の共通操作領域を、案件の木の表示・開閉から独立させる。
  アイコン表示へ切り替える場合も、ボタンのアクセシブルな名前とツールチップを残す。Issue #101 の木の実装自体は追加しない

**Checkpoint**: Issue #101 の後続実装が案件の木を折りたたんでも、共通操作を隠さず利用できる構造になっている。

---

## Phase 6: Polish と品質ゲート

- [x] T018 [P] `test/unit/server/board.test.ts`、`test/unit/web/app.test.tsx`、`test/unit/web/refetch-dialog.test.tsx` の追加分を含めて、
  対象数、CSV の非開示、XSS、外部要求0件、フォーカス契約の網羅を確認する
- [x] T019 `specs/019-refetch-all-in-nav/quickstart.md` の手順を参照し、format:check、lint、check:read-only、typecheck、
  test:coverage、build、Web E2E、markdownlint を既存設定のまま実行する。
- [x] T020 `specs/019-refetch-all-in-nav/spec.md`、`plan.md`、`tasks.md`、設計 PR で承認された docs と実装の食い違いを、
  `/speckit.analyze` の手順で確認し、Critical と High の指摘がない状態にする
- [x] T021 feature PR 本文を日本語で作成する。

  ```text
  /Users/satoshi/Documents/1_repositories/task-multi-tracker/.agents/tasks/web-task-board/feature-pr-refetch-all-in-nav.md
  ```

  設計 PR の承認・マージ、品質ゲート、未実施の E2E やスクリーンショットを明記する

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 全件操作を共通領域へ移す | T003、T009、T010、T011 |
| FR-002 折りたたみ時も操作を残す | T016、T017 |
| FR-003 API のサービス別件数 | T002、T006、T007、T008、T011 |
| FR-004 CSV 件数とファイル読み直しの説明 | T002、T008、T011 |
| FR-005 画面内 dialog | T003、T008、T014 |
| FR-006 フォーカス、Escape、Tab 循環 | T004、T012、T014 |
| FR-007 取消し時の要求0件 | T004、T013、T015 |
| FR-008 確認後だけ既存処理を開始 | T005、T009、T011、T015 |
| FR-009 秘密値と CSV パスを出さない | T002、T007、T008、T018 |
| FR-010 実行中の無効化と読み上げ | T009、T010、T011 |
| SC-001 ナビゲーション起点で開始 | T005、T009、T011 |
| SC-002 件数の正確さ | T002、T007、T018 |
| SC-003 取消し時の要求0件 | T013、T015 |
| SC-004 既存処理の維持 | T011 |
| SC-005 キーボード操作 | T004、T012、T013、T014 |
| SC-006 折りたたみ後も特定可能 | T016、T017 |

## 依存と順序

- T001 の設計文書の承認・マージが、実装タスクの開始条件である。
- Phase 2 の T002〜T005 は互いに別ファイルなので並行できる。すべて失敗を確認してから実装する。
- T006 と T007 は型とサーバー集計の順に進める。T008 は T006 と T007 のあとに進める。
- T009 は T008 のあと、T010 は T009 と既存の BoardPage の状態管理を確認してから進める。
- T012 と T013 は T014 の回帰テストとして、T014 の実装と同じ変更セットで行う。
- T016 と T017 は共通操作の配置契約に関する作業で、T009 と T010 のあとに進める。
- T018〜T021 は全ストーリーの実装と設計文書の承認・マージ後に進める。

## 並行実行の例

```text
T002: サーバー集計の失敗テスト
T003: App の配置と dialog の失敗テスト
T004: dialog のフォーカスと取消しの失敗テスト
T005: ナビゲーション起点の E2E
```

## 実装方針

1. 設計文書の承認・マージを待つ。
2. 失敗テストで対象集計、起点、確認、取消し、アクセシビリティを固定する。
3. US1 だけを先に実装し、ナビゲーション起点で既存の取り直しが動くことを確認する。
4. US2 の取消しとキーボード操作を追加し、US1 と合わせて E2E を通す。
5. US3 は共通操作を案件の木から分離した構造とアクセシブルな名前を確認する。Issue #101 の木の実装は行わない。
6. 品質ゲートと analyze を実行し、feature PR 本文を作成する。
7. 実装と検証を完了し、次のレビューに進める。

## Analyze(実装後、2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | 旧 `test:e2e` はVSIXを必要とし、長いworktreeパスのためVS Code IPCソケット上限で失敗した | 既存のWeb E2Eは成功。`test:e2e` はVSIX作成後にも実行し、残る失敗は既存ExTesterのパス長制約として記録した |
| Low | Escape のブラウザーE2Eは、フォーカス移動完了後にキーを送る必要があった | 「やめる」へのフォーカスを待ってからEscapeを送る回帰検査にした |

Critical と High の指摘はない。対象概要の重複除去、CSVパス非開示、確認後の起動、取消し時の要求0件、
フォーカス循環、ナビゲーション配置は、ユニットテストとWeb E2Eで確認した。

## main に追いついたあとの Analyze(2026-12-27)

設計の PR #112 がマージされ、main(Spec 016〜018 を含む)に追いついた。
docs/製品の画面.md と docs/画面構成.md の記述は、実装と食い違わない。Critical、High、Medium の指摘はない。
品質ゲートは、format:check、lint、check:read-only、typecheck、test:coverage(1244件)、build、
test:e2e(70本。CSP の違反がないことを確かめる E2E を含む)がすべて通った。
