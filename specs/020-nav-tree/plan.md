# Implementation Plan: 左のナビゲーションを開閉でき、案件ごとの木にし、案件を並び替える(nav-tree)

**Branch**: `feature/nav-tree` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/020-nav-tree/spec.md`

## Summary

左のナビゲーションに開閉のボタンを置き、開閉の状態をブラウザーの localStorage に残す。
案件の木を「案件名、統合ガントチャート、PR/MR、あるサービス」の形にし、取得元の行は取得元が2つ以上あるサービスにだけ出す。
「PR/MR」は、課題の画面の URL のクエリ `pulls=only` で、一覧をプルリクエストとマージリクエストだけに絞る。
案件の「上へ」「下へ」は、設定を読み、案件の並びだけを変えて、既存の `PUT /api/settings` で保存する。
サーバーの経路と保存の形は変えない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Hono、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: 開閉の状態はブラウザーの localStorage(キー `task-aggregator.nav-open`)。案件の並びは、既存の SQLite の設定

**Testing**: Vitest の画面とコアのユニットテスト、fast-check のプロパティテスト、Playwright の Web E2E

**Target Platform**: Node.js 26 の単一コンテナ Web アプリ

**Project Type**: Preact + Vite の画面と Hono サーバーを持つ Web アプリ

**Performance Goals**: 開閉と案件の開閉は、通信なしで描き直す。並び替えは `GET` と `PUT /api/settings` の2回だけ

**Constraints**: 開閉と並び替えで管理ツールへ通信しない。全部取り直しの共通操作は、閉じたときも隠さない(Spec 019)。
名前は文字として描く。CSP(Spec 017)の下で動く(文字の `style` 属性を使わない)

**Scale/Scope**: ナビゲーション、課題の画面の PR/MR の絞り込み、案件の並び替え。サーバーの API、MCP、設定の画面の作りは変えない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | localStorage には開閉の真偽だけを入れる。並び替えは既存の設定の保存と同じ形で、トークンの値を扱わない |
| II 読み取り専用 | 合格 | 管理ツールのデータを変えない。変えるのはこのアプリの設定の並びだけ |
| III API は更新ボタンを押したときだけ叩く | 合格 | 開閉、案件の開閉、並び替えは、管理ツールへ通信しない。E2E で偽のサーバーへの要求が0件であることを確かめる |
| IV ビジネスロジックのユニットテストと E2E テスト | 合格 | 並び替えと絞り込みを `src/core/` の純粋な関数にし、ユニットとプロパティで確かめる。シナリオごとに E2E を書く |
| V 品質ゲート | 合格 | 既存のゲートを弱めない |
| VI シンプルさ、設定を変えるのは Web 画面だけ | 合格 | 並びは設定の1つだけにし、既存の `PUT /api/settings` と `revision` の検査を使う。新しい API と保存先を足さない |
| 画面の変更は製品の記述を先に直す | 要承認 | 製品の記述の変更を、設計ブランチ `design/nav-tree` に置く。承認とマージの前に実装へ進まない |

設計後の再判定(2026-12-27): 原則 I〜VI は合格。製品の記述の変更は承認待ち。

## Project Structure

### Documentation (this feature)

```text
specs/020-nav-tree/
├── spec.md
├── plan.md
├── research.md
└── tasks.md
```

### Source Code (repository root)

```text
src/core/project-order.ts           # 案件の並びを1つ動かす(純粋な関数)
src/core/pull-requests.ts           # PR/MR だけを選ぶ(純粋な関数)
src/web/NavTree.tsx                 # 案件の木、案件の開閉、上へ・下へ
src/web/nav-open.ts                 # 開閉の状態を localStorage に読み書きする
src/web/App.tsx                     # 開閉のボタン、閉じたときの配置、並び替えの保存
src/web/board/api.ts                # 画面の URL の `pulls=only`。API のクエリには入れない
src/web/board/BoardPage.tsx         # PR/MR だけの一覧と、ほかの見せ方へ切り替えたときの解除
src/web/styles.css                  # 閉じたときの配置、木の字下げ
test/unit/core/project-order.test.ts
test/property/project-order.property.test.ts
test/unit/core/pull-requests.test.ts
test/unit/web/nav-tree.test.tsx
test/unit/web/app.test.tsx
test/e2e-web/view-project-tasks/*.spec.ts
```

**Structure Decision**: 既存の `src/web/App.tsx` の `Navigation` を `NavTree.tsx` へ移して大きくする。
並び替えの保存は、設定の画面と同じ `SettingsApi` を App から使う。

## Design Feedback

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md(製品の記述) | ダッシュボードの案件の選び方 | 開閉、案件ごとの木(統合ガントチャート、PR/MR、サービス)、取得元の行の出し方、並び替え | design/nav-tree | 承認待ち |
| docs/機能-案件の課題の表示.md(製品の記述) | シナリオ | `hide-the-project-list`、`view-pull-requests-of-a-project`、`reorder-projects` を足す。`view-one-connection-of-a-project` に取得元が2つ以上の前提を足す | design/nav-tree | 承認待ち |
| docs/画面構成.md | 画面の経路、ナビゲーション | 木の図と表、開閉と localStorage、`pulls=only`、並び替えの保存 | design/nav-tree | 承認待ち |
| .specify/memory/constitution.md | なし | 原則は変えない | - | - |

## Phase 0: Research Summary

[research.md](research.md) にまとめた。

- R1: 開閉の状態は localStorage。読めないときは開いた状態にする。
- R2: PR/MR の範囲は画面の URL だけに持ち、`/api/state` には送らない。絞り込みは画面の中で行う。
- R3: 並び替えは、ナビゲーションに出ている隣の案件と、設定の中の位置を入れ替える。取得元のない案件(ナビゲーションに出ない)の位置は動かさない。
- R4: 並び替えの保存は `GET` で最新の `revision` を読んでから `PUT` する。409 と 422 では並びを変えず、読み直して伝える。

## Phase 1: Design

1. `NavTree` は、案件ごとに開閉のボタン(`aria-expanded`)と案件名のリンクを並べ、下に統合ガントチャート、PR/MR、サービスの行を出す。
2. サービスの行は、取得元が1つならその取得元の失敗の印を持ち、2つ以上なら下に取得元の行を出す。
3. 開閉のボタン(`aria-expanded`、`aria-controls`)はナビゲーションの先頭に置く。閉じたときは、開閉のボタンと全部取り直しの共通操作だけを残す。
   共通操作は、Spec 019 のとおり、アイコンでも読み上げの名前とツールチップを持つ。
4. 課題の画面は `pulls=only` のとき、一覧で開き、プルリクエストとマージリクエストだけを見せ、「案件の全部を見る」で戻せる。
   ガントチャートかバーンダウンチャートを選ぶと、絞り込みを外し、URL からも外す。
5. 「上へ」「下へ」を押すと、App が設定を読み、`moveProject` で並びを変え、保存する。保存できたらナビゲーションを読み直す。
   押したボタンへフォーカスを戻す(末尾へ動いて押せなくなったら、反対の操作へ移す)。
