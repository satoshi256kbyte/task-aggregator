# Implementation Plan: 課題の親子関係(parent-child)

**Branch**: `feature/parent-child` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md)、[research.md](research.md)

## Summary

Backlogの`parentIssueId`と親課題列付きCSV、GitHubの課題の応答にある`parent_issue_url`(同じリポジトリの親課題)を、共通`Task.parentId`へそろえて控えへ保存する。
GitLabのエピック、タスク、課題リンクは、現在の課題取得モデルとサービスの利用条件が異なるため、今回の親子関係にはしない。
一覧とガントは保存済みの親子関係と既存のPR/MRリンクから、親課題、子課題、PR/MRの最大3階層を導出する。
「子課題を隠す」は画面内だけの状態とし、子課題とその下のPR/MRを隠すが、表示中の課題に直接つながるPR/MRは残す。
バーンダウンと進捗横棒は、表示対象の`issue`を親子関係にかかわらずすべて数える。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Hono、Preact、Vite、better-sqlite3、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: SQLiteの課題控え。`tasks.parent_id`を追加し、キャッシュを作り直すマイグレーションを入れる

**Testing**: Vitestのユニットテスト、fast-checkのプロパティテスト、PlaywrightのWeb E2E、既存の品質ゲート

**Target Platform**: Node.js 26の単一コンテナWebアプリとデスクトップブラウザー

**Project Type**: HonoサーバーとPreact画面を持つWebアプリ

**Performance Goals**: 親子木の導出は保存済みタスクと既存リンクを使い、表示操作で外部通信を0回にする。
親子関係は更新・全部取り直しで取る既存の課題の応答だけから読み、呼び出しを増やさない

**Constraints**: 外部サービスは読み取り専用。画面を開いたときやスイッチ操作ではAPIを呼ばない。
親子関係は同じサービス・同じ取得元の課題だけにし、GitLabのエピック、タスク、課題リンクは今回扱わない。
循環、欠損、絞り込みによる親不在でも課題を隠さず、表示深さを3階層に制限する。
設計ブランチの製品記述・API・データ・画面変更が人に承認されるまで実装しない

**Scale/Scope**: 既存のBacklog、GitHub、GitLabの課題取得とキャッシュ、課題画面の一覧・ガント・バーンダウン・進捗横棒。
新しいサービス、認証、MCPの書き込み、GitLab Work Itemの共通化は含めない

## Constitution Check

*GATE: Phase 0 research前とPhase 1 design後に確認する。*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 親子関係はIDだけを保存し、本文、コメント、トークン、認証情報を保存・表示しない。Backlog APIキーをエラー文へ出さない既存の境界を維持する |
| II 読み取り専用 | 合格 | Backlog、GitHub、GitLabへ取得だけを行い、親子関係を変更するAPIを呼ばない |
| III APIは更新ボタンを押したときだけ | 合格 | 親子関係の取得は更新または全部取り直しの中だけで、画面表示・スイッチ・並び替えは控えから導出する |
| IV ユニットテストとE2Eテスト | 合格 | 正規化、キャッシュ統合、木、循環、集計をユニット・プロパティで、一覧とガントの操作をE2Eで確認する |
| V 品質ゲート | 合格 | 型検査、lint、format、coverage、mutation、E2E、Markdown、SCA、SASTを弱めず実行する |
| VI シンプルさ | 合格 | 既存のTask、cache、links、list-tree、ganttの経路を拡張し、GitLabの別Work Itemモデルや新しいAPIを追加しない |
| 製品の記述を先に直す | 承認待ち | `design/parent-child`で製品記述、外部API、データ構造、画面構成を更新した。設計PR作成前で、人の承認とマージを待つ |

## Design Feedback

*GATE: `/speckit.tasks`の前に各行へ設計PRの成果物があり、機能PRのマージ前に設計PRがマージされていること。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md | 課題の画面、課題の画面のねらい | 親課題、子課題、PR/MRを最大3階層で見せ、「子課題を隠す」を追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| docs/機能-親子関係.md | 新規 | 親子を木で見る、子課題を隠す、更新で反映するシナリオを追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| docs/機能-見せ方の切り替え.md | 課題の親子関係 | 親子の表示、欠損・循環・絞り込み、並びを追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| docs/外部API.md | Backlog、GitHub、GitLab | 親IDの取得元、GitHubの`parent_issue_url`、GitLabの対象外と調査根拠を追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| docs/データ構造.md | Task、控え、マイグレーション、課題の親子関係 | `parentId`、`tasks.parent_id`、表示木、集計対象を追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| docs/画面構成.md | 課題の画面、一覧、ガント | 最大3階層、`aria-level`、スイッチ、親不在、並び、集計を追加 | `design/parent-child`(dd00fb9、PR作成待ち) | 承認待ち |
| .specify/memory/constitution.md | なし | 変更しない | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/024-parent-child/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/adapters/backlog.ts          # Backlog API parentIssueIdの正規化
src/adapters/backlog-csv.ts      # CSV親課題列の解決
src/adapters/github.ts            # parent_issue_urlの正規化
src/core/types.ts                # Task.parentIdとキャッシュ版
src/core/list-tree.ts             # 親課題・子課題・PR/MRの表示木
src/core/branches.ts             # ガントの課題木と枝
src/core/list-sort.ts             # 親子の兄弟並び
src/core/view-state.ts            # 表示対象と親子関係の統合
src/core/burndown.ts              # issue全件を数える既存契約の維持
src/core/progress-gauge.ts        # issue全件を数える既存契約の維持
src/server/sync/refresh.ts        # 更新時の親IDの統合
src/server/sync/refetch.ts        # 全部取り直し時の親IDの統合
src/db/migrations/0005_cache_parent.sql # tasks.parent_id付きキャッシュ再構築
src/db/cache-read.ts              # parent_idの読み取りと形検証
src/db/cache-write.ts             # parent_idの保存
src/core/messages.ts              # TaskViewの親IDを画面側へ渡す契約
src/web/board/BoardPage.tsx       # 子課題表示状態と表示木への入力
src/web/board/TaskList.tsx        # 親子行とaria-level
src/web/board/GanttView.tsx       # 親子行、枝、隠し状態
src/web/styles.css                # スイッチと階層表示

test/unit/backlog-csv.test.ts
test/unit/backlog-csv-adapter.test.ts
test/unit/adapters/backlog.test.ts
test/unit/adapters/github.test.ts
test/unit/adapters/gitlab.test.ts
test/unit/db/cache.test.ts
test/unit/db/migrate.test.ts
test/unit/merge.test.ts
test/unit/refresh.test.ts
test/unit/refetch.test.ts
test/unit/view-state.test.ts
test/unit/branches.test.ts
test/unit/burndown.test.ts
test/unit/core/list-tree.test.ts
test/unit/core/list-sort.test.ts
test/unit/core/progress-gauge.test.ts
test/unit/web/board/task-list.test.tsx
test/unit/web/board/gantt-view.test.tsx
test/unit/web/board/board-page.test.tsx
test/property/backlog-csv.property.test.ts
test/property/list-tree.property.test.ts
test/property/cache-store.property.test.ts
test/e2e-web/parent-child/see-issue-tree.spec.ts
test/e2e-web/parent-child/hide-children.spec.ts
test/e2e-web/parent-child/refresh-relations.spec.ts
```

**Structure Decision**: `Task.parentId`を既存の取得・キャッシュ経路へ追加し、表示木は`src/core/`の純粋な関数で導出する。
一覧とガントは同じ木の入力を使う。PR/MRの既存リンクは親子関係とは別の枝として、該当する課題の下へ展開する。
GitLabのWork Item専用の取得経路は追加しない。

## Phase 0: Research Summary

[research.md](research.md)にまとめた。

- R-01: Backlog APIの`parentIssueId`を追加呼び出しなしで使う。
- R-02: Backlog CSVの親列は任意で、`親課題`と`親課題キー`を解決する。
- R-03: GitHubの課題の応答の`parent_issue_url`を読み、追加の呼び出しは足さない。
- R-04: GitLabのエピック、タスク、課題リンクは今回の親子関係にしない。
- R-05: `parentId`と`parent_id`を追加し、キャッシュを作り直す。
- R-06: 親不在、欠損、循環、深さ上限でも課題を隠さない。
- R-07: バーンダウンと進捗横棒はissue全件を数える。

## Phase 1: Design Decisions

1. Backlog APIでは、各課題の`parentIssueId`を`backlog:{host}/{projectKey}-{keyId}`へ解決する。CSVでは、全行を先にキー索引へ入れ、親列の値を同じ索引へ解決する。
2. GitHubでは、課題の応答の`parent_issue_url`が同じリポジトリの課題を指すときだけ`parentId`を付ける。追加の呼び出しはなく、課題の取得が失敗したときは既存の仕組みで前回の控えを残す。
3. `Task.parentId`と`tasks.parent_id`を保存する。キャッシュ再構築のマイグレーションで設定を残し、起動時に全部取り直しを案内する。差分更新では変更された課題の親だけを更新し、全部取り直しでは全件を更新する。
4. `buildTaskTree`は親IDを同じ取得元のタスク索引へ照合し、親が表示対象にあるときだけ子枝を作る。循環はID順で関係を外し、深さは親課題、子課題、PR/MRの3階層に制限し、孫にあたる課題は最上位に置く。
5. `hideChildren`は`BoardPage`の画面内状態として一覧とガントへ渡す。親課題の下に並ぶ子課題とそのPR/MRを隠すが、親が見えない最上位の子課題と、表示中の課題に直接つながるPR/MRは残す。ページを開き直すとオフへ戻す。
6. 親子の表示木は一覧とガントで共有し、一覧の`aria-level`とガントの行順を同じ値から作る。集計は木の深さではなく、表示対象のissue全件から計算する。

## Phase 1 Constitution Re-check

原則I〜VIは合格。親子関係は読み取り専用で、更新・全部取り直しの中だけで取得する。親ID以外の本文やコメントは保存しない。
画面表示は保存済みタスクから導出し、GitLabの利用プラン差やWork Item種別を既存Taskモデルへ持ち込まない。
ただし、製品記述と技術設計の変更は`design/parent-child`で人の承認待ちであり、承認・設計PRマージ前に実装へ進めない。

## Complexity Tracking

なし。既存のTask、キャッシュ、表示木、リンク展開を拡張し、別のデータベースや依存を追加しない。
GitHubの親IDは既存の課題の応答から読み、呼び出しを増やさない。

## 実装停止条件

製品記述・外部API・データ構造・画面構成の設計PRが人に承認され、マージされるまで実装しない。
