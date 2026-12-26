# Implementation Plan: Web の課題の画面の見せ方の切り替え(web-task-views)

**Branch**: `feature/web-task-views` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/014-web-task-views/spec.md`

## Summary

013 で一覧だけにした課題の画面に、ガントチャート、バーンダウンチャート、イナズマ線、PR と MR の札と枝、検索ボックスを足す。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 期間、残り、イナズマ線、札、枝の決め方は、既存の `src/core/`(`gantt.ts`、`burndown.ts`、`lightning.ts`、`tags.ts`、`branches.ts`)を使う。
  ガントの横軸を日付の範囲にするため、`gantt.ts` に、範囲を渡して棒の位置を決める関数を足す(research R1)
- 画面は `src/web/board/` に、`GanttView.tsx`、`BurndownView.tsx`、`PullTags.tsx`、`SearchBox.tsx`、`ViewSwitch.tsx` を足す。
  描くのは Preact と SVG だけで、チャートのライブラリは足さない(research R2)
- 共通のタスクに `tags` と `milestones` を足し、3つのアダプターと Backlog の CSV で取る(docs/外部API.md)。
  `task_tags` と `task_milestones` に書く。古い控えは、マイグレーション `0003` で作り直す(research R3)
- 控えを作り直した起動では、ナビゲーションの応答の `cacheRebuilt` で画面へ伝える(設計 PR、Design Feedback)
- 検索の候補と当てはまりは、`src/core/search.ts` の純粋な関数(research R4)
- 調べたこと: [research.md](research.md)、型: [data-model.md](data-model.md)、HTTP の差分: [contracts/http.md](contracts/http.md)、
  確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし。Preact で SVG を描く

**Storage**: マイグレーション `0003` で、控えのテーブルを作り直す(設定は作り直さない)

**Testing**: Vitest(core の純粋な関数、アダプターの MSW、jsdom の画面)、fast-check(検索の当てはまり、範囲を渡した棒の位置)、
Playwright(17シナリオ。013 の E2E の見せ方の既定の変更に合わせた直しを含む)。StrykerJS は `src/core/` と `src/adapters/`

**Target Platform**: 011 のコンテナ

**Project Type**: Web アプリ(1コンテナ、1プロセス)

**Performance Goals**: 時間の目標は置かない(012、013 と同じ)

**Constraints**: 見せ方の切り替え、検索、サービスの印で、外へ通信しない。札の色のコントラストは docs のとおり(明るいテーマと暗いテーマ)。
拡張機能のビルドとテストは壊さない

**Scale/Scope**: 要件 FR-001〜FR-015、17シナリオ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 通信の経路は変えない。足すのはラベルとマイルストーンの項目の読み取りだけ |
| II 読み取り専用 | 合格 | GraphQL は query のまま、項目を足すだけ |
| III 更新を押したときだけ | 合格 | 見せ方と検索は画面の中だけ。控えの作り直しのあとも、自動では取りに行かず、全部取り直すよう伝える |
| IV テスト | 合格 | 17シナリオに E2E を1つずつ。core は既存のユニットとプロパティを使い、足す関数にもテストを足す |
| V 品質ゲート | 合格 | 既存の検査をそのまま通す |
| VI シンプルさ | 合格 | チャートのライブラリを足さない。控えはタグとマイルストーンの値だけを足す |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-27): 合格。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/画面構成.md | HTTP API(範囲のない `GET /api/state`) | 控えを作り直した起動を、ナビゲーションの応答の `cacheRebuilt` で画面へ伝え、上の帯の上に知らせを出す | design/cache-rebuild-notice | push-pending |
| docs/(製品の記述) | None | None | - | - |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/014-web-task-views/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── http.md
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
src/
├── adapters/              # ラベルとマイルストーンを取る(backlog、github、github-projects、gitlab)
├── core/
│   ├── types.ts           # Task に tags と milestones を足す
│   ├── normalize.ts       # tags(50件)と milestones(20件)をそろえる
│   ├── gantt.ts           # 日付の範囲を渡して棒の位置を決める関数を足す
│   └── search.ts          # 検索の候補と当てはまり
├── db/
│   ├── migrations/0003_cache_tags.sql  # 控えのテーブルを作り直す
│   ├── migrate.ts         # 控えを作り直した版を返す
│   ├── cache-read.ts      # task_tags と task_milestones を読む
│   └── cache-write.ts     # task_tags と task_milestones を書く
├── server/
│   ├── board.ts           # ナビゲーションの応答に cacheRebuilt を足す
│   └── main.ts            # マイグレーションの結果から cacheRebuilt を決める
└── web/
    ├── App.tsx            # 控えを作り直したことの知らせ
    └── board/
        ├── BoardPage.tsx  # 見せ方の切り替え、検索ボックス、札の絞り込みと並び
        ├── ViewSwitch.tsx
        ├── GanttView.tsx  # 棒、枝、今日の縦線、イナズマ線
        ├── BurndownView.tsx
        ├── PullTags.tsx   # 下書き、承認、CI、競合、不明の札
        └── SearchBox.tsx  # combobox と listbox、キーワードの札

test/
├── unit/core/、unit/adapters/、unit/db/、unit/web/board/、property/
└── e2e-web/{switch-task-view,filter-tasks}/
```

**Structure Decision**: 決め方は `src/core/` の既存の関数を使い、Web は描くだけにする。拡張機能の `src/webview/render.ts` の描き方は参考にするが、
DOM を直接組まず Preact で書く(013 と同じ)。

## Complexity Tracking

なし。
