# Implementation Plan: 一覧の操作と課題・PR/MRのつながりを見直す(list-view)

**Branch**: `feature/list-view` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/021-list-view/spec.md`

## Summary

一覧の「リンク」列をなくし、タスク名の横にコピーのアイコンを置く。
「選ぶ」列の見出しを見えている行の全選択・全解除チェックにし、一覧上部の全選択ボタンをなくす。
課題を親行、PR/MRを子行として表示し、子行にも自身の情報と操作を出す。Backlog課題キーでつながるGitHub PR・GitLab MRも同じ木にする。
選択した課題を、検査済みの `openUrl` だけから最大10件まで新しいタブで開き、対象外・上限超過・ブラウザー拒否の件数を通知する。
列の見出しを押して昇順、降順、既定順を切り替える。PR/MRの札絞り込み中または`pulls=only`では子行を平らにする。
サーバーAPI、SQLite、MCP、外部サービス取得は変更しない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Vite、Hono、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: 変更なし。選択と通知は画面内だけで持ち、既存の控えと `BoardState.links` を読む

**Testing**: Vitest、fast-check、Playwright、既存の品質ゲート。シナリオごとにE2Eを対応させる

**Target Platform**: Node.js 26の単一コンテナWebアプリ。デスクトップブラウザーのキーボード操作を含む

**Project Type**: Preact + Viteの画面とHonoサーバーを持つWebアプリ

**Performance Goals**: 一覧の選択、関係の木、列の並び、コピーは管理ツールへ通信せず、手元のデータだけで描き直す。
ブラウザーで開く操作は、1回につき最大10件を対象にする

**Constraints**: `openUrl` はサーバーが検査したものだけを使い、URLを画面で作らない。
新しいタブには `noopener` を付ける。CSPのインラインstyle制約を守る。親子関係はIssue #104の対象として実装しない。
一覧は課題を親、PR/MRを子とする2階層を使い、将来の親子関係に備えて深さを表現できるようにする。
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
| 画面変更は製品の記述を先に直す | 合格 | `design/list-view` の変更が承認された。設計PRは未作成で、push待ち |

## Design Feedback

*GATE: すべての変更先に設計PRが必要。承認とマージ後にこの機能のPRをマージする。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md(製品の記述) | 課題の画面、課題の画面のねらい | 列を減らしたコピー、見出しの全選択、選択した課題をブラウザーで開く、一覧のつながりを追加 | 未作成(push 待ち) | 承認済み |
| docs/機能-課題のリンクのコピー.md(製品の記述) | シナリオ | `copy-task-links/copy-one-link` と `copy-task-links/select-all-visible` の操作をアイコンと見出しチェックへ更新 | 未作成(push 待ち) | 承認済み |
| docs/機能-見せ方の切り替え.md(製品の記述) | シナリオ | `switch-task-view/see-pull-requests-under-their-tasks` を一覧にも広げ、新しいブラウザーで開くシナリオとポップアップ許可の案内を追加 | 未作成(push 待ち) | 承認済み |
| docs/画面構成.md | 課題の画面の一覧 | 列、親子行、全選択チェック、列見出しによる並び替え、平らに表示する条件、ブラウザーで開く上限、拒否時のポップアップ許可案内と通知を追加 | 未作成(push 待ち) | 承認済み |
| docs/機能-見せ方の切り替え.md(製品の記述) | シナリオ | `switch-task-view/sort-list-by-column` を追加し、つながりを親行・子行で表示するよう更新 | 未作成(push 待ち) | 承認済み |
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
src/core/branches.ts                 # ガントの課題・PR/MRの枝を導出する純粋な関数
src/core/list-tree.ts                # 一覧の親行・子行を導出する純粋な関数
src/core/list-sort.ts                # 一覧の列並びと見出し操作を導出する純粋な関数
src/web/board/BoardPage.tsx          # 選択、列並び、コピー、ブラウザーで開く通知
src/web/board/TaskList.tsx           # 一覧の列、親子行、選択、タスク名横のコピーアイコン
src/web/styles.css                   # 一覧の親子行とコピーアイコンの配置

test/unit/core/list-sort.test.ts
test/unit/branches.test.ts            # ガントの枝の導出
test/unit/web/board/board-page.test.tsx
test/unit/web/board/task-list.test.tsx
test/property/list-sort.property.test.ts
test/property/list-tree.property.test.ts

test/e2e-web/switch-task-view/see-pull-requests-under-their-tasks.spec.ts
test/e2e-web/switch-task-view/sort-list-by-column.spec.ts

test/e2e-web/screenshots/screens.spec.ts
```

**Structure Decision**: 既存の `BoardPage` と `TaskList` を拡張し、一覧の親子行は `src/core/list-tree.ts`、
列の比較と見出し操作は `src/core/list-sort.ts` に置く。
`Link` から課題を親、PR/MRを子へ展開し、トップレベル行だけを列順で並べる。ブラウザーで開く操作は `BoardPage` のクリック処理に限定し、サーバーや保存へ広げない。

## Phase 0: Research Summary

[research.md](research.md) にまとめた。

- R1: 見出しチェックは現在見えている行だけを対象にし、途中状態を持つ。
- R2: ブラウザーで開く対象は最大10件とし、`openUrl`なし、上限超過、ブラウザー拒否を別に通知する。
- R3: 既存の `links` から課題を親、PR/MRを子へ展開し、親が見えない相手と未接続PR/MRをトップレベルに残す。
- R4: 親子関係はIssue #104の対象として追加しない。
- R5: 列見出しの比較は画面内の純粋な関数で行い、札絞り込み中と`pulls=only`ではPR/MRを平らにする。
- R6: API、保存データ、外部取得を変更せず既存の一覧部品を拡張する。

## Phase 1: Design Decisions

1. 見出しのチェックは、表示行のID集合と既存の `selected` を比較して `checked`、`indeterminate`、`disabled` を決める。
   Preactの再描画でDOMの `indeterminate` を同期し、`aria-label` と状態も付ける。
2. 選択した課題をブラウザーで開く操作は、表示順の一覧エントリーと `selected` から対象を作り、最大10件を `window.open` する。
   URLは `openUrl` をそのまま使い、`opener = null`を設定し、戻り値が `null` のものを拒否として数える。
3. 一覧の木は、`Link` の `issueId` と `branchId` を表示中のタスクIDへ索引し、課題の下へPR/MRの子行を作る。
   親課題が見えない相手と、つながりのないPR/MRはトップレベルに残し、札絞り込み中と`pulls=only`では平らにする。
4. 列の並びは純粋な比較関数で決める。トップレベルだけを列順で並べ、子行はID昇順にする。
   同じ列を押すたびに昇順、降順、既定順へ戻し、空欄は両方向で最後にする。
5. 子行にもアイコン、題名、札、状態、担当、日付、選択欄、コピーアイコンを出す。選択とまとめ操作はタスクIDで重複を除く。
6. 親子関係の表示領域を予約するだけで、親子データを先取りして扱わない。

## Phase 1 Constitution Re-check

原則I〜VIは合格。製品の記述と画面構成は`design/list-view`で変更され、承認済みとした。設計PR番号は`未作成(push 待ち)`。
親子行と列見出しの並び替えは、既存のAPI、保存データ、外部取得を変更せず画面内で実装する。

## Complexity Tracking

なし。新しいAPI、保存先、依存、コンテナ、認証経路を追加しない。
