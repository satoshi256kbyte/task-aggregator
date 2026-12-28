# Implementation Plan: 一覧の操作と課題・PR/MRのつながりを見直す(list-view)

**Branch**: `feature/list-view` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/021-list-view/spec.md`

## Summary

一覧の「リンク」列をなくし、タスク名の横にコピーのアイコンを置く。
「選ぶ」列の見出しを見えている行の全選択・全解除チェックにし、一覧上部の全選択ボタンをなくす。
選択した課題を、検査済みの `openUrl` だけから最大10件まで新しいタブで開き、対象外・上限超過・ブラウザー拒否の件数を通知する。
既存の `links` を使って、課題とPR/MRのつながりを双方の行のタスク欄に出す。
サーバーAPI、SQLite、MCP、外部サービス取得は変更しない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Vite、Hono、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: 変更なし。選択と通知は画面内だけで持ち、既存の控えと `BoardState.links` を読む

**Testing**: Vitest、fast-check、Playwright、既存の品質ゲート。シナリオごとにE2Eを対応させる

**Target Platform**: Node.js 26の単一コンテナWebアプリ。デスクトップブラウザーのキーボード操作を含む

**Project Type**: Preact + Viteの画面とHonoサーバーを持つWebアプリ

**Performance Goals**: 一覧の選択、関係表示、コピーは管理ツールへ通信せず、手元のデータだけで描き直す。
ブラウザーで開く操作は、1回につき最大10件を対象にする

**Constraints**: `openUrl` はサーバーが検査したものだけを使い、URLを画面で作らない。
新しいタブには `noopener` を付ける。CSPのインラインstyle制約を守る。親子関係はIssue #104の対象として実装しない。
設計PRの承認とマージ前に実装へ進まない

**Scale/Scope**: 既存の一覧の表示行と選択集合。新しいサーバー経路、保存項目、外部サービス取得は作らない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | URLはサーバーが検査した `openUrl` だけを使い、題名と通知は文字として表示する。トークンを扱わない |
| II 読み取り専用 | 合格 | 外部ページを開くだけで、管理ツールの課題やPR/MRを変更しない。管理ツールへの要求も追加しない |
| III APIは更新ボタンを押したときだけ叩く | 合格 | 一覧操作は既存の控えと画面内データだけを使い、外部APIへ通信しない |
| IV ユニットテストとE2Eテスト | 合格 | 関係整理と開く対象の判定を純粋なテストで、画面操作をシナリオ対応E2Eで確かめる |
| V 品質ゲート | 合格 | 既存の型検査、lint、format、coverage、mutation、E2E、Markdown、SCA、SASTを弱めない |
| VI シンプルさ | 合格 | 既存の `BoardState.links`、`openUrl`、選択状態、コピー関数を再利用し、新しいAPIや保存先を足さない |
| 画面変更は製品の記述を先に直す | 要承認 | `design/list-view` に製品の記述と `docs/画面構成.md` の変更案を置き、人の承認を待つ |

## Design Feedback

*GATE: すべての変更先に設計PRが必要。承認とマージ後にこの機能のPRをマージする。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md(製品の記述) | 課題の画面、課題の画面のねらい | 列を減らしたコピー、見出しの全選択、選択した課題をブラウザーで開く、一覧のつながりを追加 | design/list-view | 承認待ち |
| docs/機能-課題のリンクのコピー.md(製品の記述) | シナリオ | `copy-task-links/copy-one-link` と `copy-task-links/select-all-visible` の操作をアイコンと見出しチェックへ更新 | design/list-view | 承認待ち |
| docs/機能-見せ方の切り替え.md(製品の記述) | シナリオ | `switch-task-view/see-pull-requests-under-their-tasks` を一覧にも広げ、新しいブラウザーで開くシナリオを追加 | design/list-view | 承認待ち |
| docs/画面構成.md | 課題の画面の一覧 | 列、関係表示、全選択チェック、ブラウザーで開く上限と通知を追加 | design/list-view | 承認待ち |
| .specify/memory/constitution.md | なし | 変更しない | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/021-list-view/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── list-controls.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/core/branches.ts                 # 一覧用の課題・PR/MR関係を導出する純粋な関数
src/web/board/BoardPage.tsx          # 選択、見出しチェック、コピー、ブラウザーで開く通知
src/web/board/TaskList.tsx           # 一覧の列、関係表示、タスク名横のコピーアイコン
src/web/styles.css                   # 一覧の関係表示とコピーアイコンの配置

test/unit/core/branches.test.ts      # 一覧関係の導出
test/unit/web/board/board-page.test.tsx # 見出し選択とブラウザーで開く操作
test/unit/web/board/task-list.test.tsx  # 列、関係、アクセシビリティ
test/e2e-web/view-project-tasks/see-pull-requests-under-their-tasks.spec.ts
test/e2e-web/view-project-tasks/open-selected-tasks-in-browser.spec.ts
test/e2e-web/view-project-tasks/select-all-visible.spec.ts
```

**Structure Decision**: 既存の `BoardPage` と `TaskList` を拡張し、関係導出の純粋な処理は既存の
`src/core/branches.ts` に `listRelationships` として置く。`Link` から課題とPR/MRの双方を導出する処理を、Ganttの枝の決定と同じコア領域でテストする。
ブラウザーで開く操作は `BoardPage` のクリック処理に限定し、サーバーや保存へ広げない。

## Phase 0: Research Summary

[research.md](research.md) にまとめた。

- R1: 見出しチェックは現在見えている行だけを対象にし、途中状態を持つ。
- R2: ブラウザーで開く対象は最大10件とし、`openUrl`なし、上限超過、ブラウザー拒否を別に通知する。
- R3: 既存の `links` から課題とPR/MRの双方の関係を導出し、見えている相手だけ表示する。
- R4: 親子関係はIssue #104の対象として追加しない。
- R5: API、保存データ、外部取得を変更せず既存の一覧部品を拡張する。

## Phase 1: Design Decisions

1. 見出しのチェックは、表示行のID集合と既存の `selected` を比較して `checked`、`indeterminate`、`disabled` を決める。
   Preactの再描画でDOMの `indeterminate` を同期し、`aria-label` と状態も付ける。
2. 選択した課題をブラウザーで開く操作は、表示順の `listTasks` と `selected` から対象を作り、最大10件を `window.open` する。
   URLは `openUrl` をそのまま使い、`noopener,noreferrer` を指定し、戻り値が `null` のものを拒否として数える。
3. 一覧の関係は、`Link` の `issueId` と `branchId` を表示中のタスクIDへ索引し、相手の `BoardTask` と `strength` を渡す。
   見えている相手だけを表示し、相手の `openUrl` の有無に応じてリンクまたは文字にする。
4. コピーのアイコンと関係のリンクには、題名を含むアクセシブルな名前を付ける。関係の強さは表示文字または読み上げで伝える。
5. 親子関係の表示領域を予約するだけで、親子データを先取りして扱わない。

## Phase 1 Constitution Re-check

原則I〜VIは合格。製品の記述と画面構成は `design/list-view` で変更案を作成し、承認待ちとした。
設計PRの承認とマージ前に実装へ進まないため、現時点でこの機能の本番コードは変更しない。

## Complexity Tracking

なし。新しいAPI、保存先、依存、コンテナ、認証経路を追加しない。
