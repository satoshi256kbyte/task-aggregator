# Tasks: 左のナビゲーションを開閉でき、案件ごとの木にし、案件を並び替える

**Input**: [spec.md](spec.md)、[plan.md](plan.md)、[research.md](research.md)

**Tests**: constitution 原則 IV により、ユニットテストと E2E を先に書き、失敗を確かめてから実装する。
E2E の名前は、製品の記述のシナリオの id にそろえる。

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 設計ブランチ `design/nav-tree` の製品の記述と docs/画面構成.md の変更が、人の承認を得てマージされたことを確かめる。
  plan.md の Design Feedback の表に、設計 PR の番号と状態を書く

## Phase 2: Foundational

- [X] T002 [P] `test/unit/core/project-order.test.ts` と `test/property/project-order.property.test.ts` に、
  見えている案件の隣と入れ替えること、見えない案件の位置が変わらないこと、端では変わらないこと、
  入れ替えても案件の集まりが変わらないことのテストを書く。赤を確かめる
- [X] T003 [P] `test/unit/core/pull-requests.test.ts` に、`pull_request` と `merge_request` だけを選ぶテストを書く。赤を確かめる
- [X] T004 `src/core/project-order.ts` に `moveProject` を、`src/core/pull-requests.ts` に `pullRequestsOnly` を書き、
  T002 と T003 を通す

## Phase 3: User Story 1 - ナビゲーションを閉じて、課題の画面を広く使う (Priority: P1) 🎯 MVP

- [X] T005 [P] [US1] `test/unit/web/app.test.tsx` に、閉じると案件の木が隠れ、開閉のボタンと全部取り直しの共通操作が残ること、
  `aria-expanded` が変わること、localStorage の値で初めの状態が決まること、読めないときは開くことのテストを書く。赤を確かめる
- [X] T006 [P] [US1] `test/e2e-web/view-project-tasks/hide-the-project-list.spec.ts` に、閉じると課題の画面が広がり、
  開き直しても閉じたままで、開き直せることの E2E を書く。赤を確かめる
- [X] T007 [US1] `src/web/nav-open.ts` と `src/web/App.tsx`、`src/web/styles.css` に、開閉のボタン、閉じたときの配置、
  localStorage の読み書きを書く。T005 と T006 を通す

## Phase 4: User Story 2 - 案件ごとの木で選ぶ (Priority: P1)

- [X] T008 [P] [US2] `test/unit/web/nav-tree.test.tsx` に、木の行の並び、リンクの先、取得元が1つのときは取得元の行を出さず
  サービスの行に失敗の印を付けること、案件の開閉、いま見ている案件が開いて出ることのテストを書く。赤を確かめる
- [X] T009 [P] [US2] `test/unit/web/board/board-page.test.tsx` に、`pulls=only` で一覧が PR/MR だけになり、
  ガントチャートへ切り替えると絞り込みが外れることのテストを書く。赤を確かめる
- [X] T010 [P] [US2] `test/e2e-web/view-project-tasks/view-pull-requests-of-a-project.spec.ts` に、PR/MR を押すと
  PR/MR だけが一覧に出て、案件の全部に戻せる E2E を書く。赤を確かめる
- [X] T011 [US2] `src/web/NavTree.tsx` を書き、`src/web/App.tsx` の `Navigation` から使う。T008 を通す
- [X] T012 [US2] `src/web/board/api.ts` と `src/web/board/BoardPage.tsx` に、`pulls=only` の読み書きと絞り込みを書く。
  `/api/state` のクエリには入れない。T009 と T010 を通す
- [X] T013 [US2] 既存の E2E(`view-project-tasks/*`、`switch-task-view/*`、`refetch-all-tasks/*` など)のうち、
  取得元が1つのサービスで取得元の行を押していたものを、新しい木に合わせて直す。シナリオの中身は変えない

## Phase 5: User Story 3 - 木の上で案件を並び替える (Priority: P2)

- [X] T014 [P] [US3] `test/unit/web/nav-tree.test.tsx` と `test/unit/web/app.test.tsx` に、「上へ」「下へ」の押せる状態、
  押すと設定を読んで並びだけを変えて保存すること、409 と 422 と通信の失敗で並びを変えずに伝えること、
  フォーカスが残ることのテストを書く。赤を確かめる
- [X] T015 [P] [US3] `test/e2e-web/view-project-tasks/reorder-projects.spec.ts` に、並び替えがナビゲーションと設定の画面に残り、
  キーボードでもでき、管理ツールへの要求が0件である E2E を書く。赤を確かめる
- [X] T016 [US3] `src/web/NavTree.tsx` と `src/web/App.tsx` に、並び替えの操作と保存を書く。T014 と T015 を通す

## Phase 6: Polish と品質ゲート

- [X] T017 `test/e2e-web/screenshots/screens.spec.ts` に、ナビゲーションを閉じた課題の画面と、PR/MR の画面を足す。
  変える前と後のスクリーンショットを、明るいテーマと暗いテーマで撮る
- [X] T018 品質ゲート(format:check、lint、check:read-only、typecheck、test:coverage、build、test:e2e、markdownlint)を通す。
  検査を弱める変更はしない
- [X] T019 実装のあと、spec、plan、tasks、docs、コードの食い違いを `/speckit.analyze` の形で確かめ、この下に書く
- [X] T020 機能の PR の本文を日本語で書く

## 要件と作業の対応

| 要件 | 作業 |
| --- | --- |
| FR-001 開閉の操作と、閉じたときの広がり | T005、T006、T007 |
| FR-002 閉じても開く操作と共通操作を残す | T005、T007 |
| FR-003 開閉の状態をブラウザーに残す | T005、T006、T007 |
| FR-004 木の行の並び | T008、T011 |
| FR-005 案件名と統合ガントチャート | T008、T011 |
| FR-006 PR/MR だけの一覧と URL | T003、T009、T010、T012 |
| FR-007 取得元の行は2つ以上のときだけ | T008、T011、T013 |
| FR-008 案件の開閉と、見ている案件を開く | T008、T011 |
| FR-009 上へ・下へと保存 | T002、T004、T014、T015、T016 |
| FR-010 読み上げとキーボード | T005、T008、T014、T015 |
| FR-011 管理ツールへ通信しない | T006、T015 |
| SC-001〜SC-006 | T006、T008、T010、T015、T018 |

## 依存と順序

- T001(設計の承認とマージ)が先。T002〜T004 のあとに各 User Story を進める。
- US1(T005〜T007)と US2(T008〜T013)は同じ `App.tsx` を変えるので、US1 を先にする。US3 は US2 のあと。
- T013 は T011 のあと。T017〜T020 は最後に順に行う。

## Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | Edge Cases の「取得元が1つのサービスの失敗の印」と「PR/MR からほかの見せ方へ切り替えたら絞り込みを外す」が、要件になかった | FR-006 と FR-007 に足した。T008、T009 で確かめる |
| Medium | AGENTS.md は `/speckit.tasks` の前に、Design Feedback の表のすべての行に設計の PR があることを求める。設計ブランチ `design/nav-tree` はあるが、PR はまだない(エージェントは push できない) | 利用者の push のあとに設計の PR を作り、表に番号を書く。実装は設計の PR のマージのあと(T001) |
| Low | 並び替えは設定の案件の並びを変えるので、全部取り直しで取得元を回る順も変わる | 取り直しの結果は順に依存しない。docs/画面構成.md に書く |

Critical と High の指摘はない。FR-001〜FR-011 と SC-001〜SC-006 は、上の「要件と作業の対応」の表のタスクで受ける。
constitution の原則に反するところはない。製品の記述の変更は、人の承認を待つ。

## Analyze（実装後、2026-12-28）

| 確認項目 | 結果 | 根拠 |
| --- | --- | --- |
| 要件と実装 | 合格 | FR-001〜FR-011を開閉、案件の木、PR/MR絞り込み、並び替え、読み上げ対応で実装した |
| タスクとテスト | 合格 | T002〜T018のユニット、プロパティ、E2E、スクリーンショット、品質ゲートを実施した |
| 製品の記述との整合 | 合格 | 設計ブランチの承認済み文書を読み、製品の記述はこのブランチへコピーしていない |
| セキュリティ | 合格 | 名前を文字として描き、`pulls=only`を`/api/state`へ送らず、CSPのインラインstyle制約を守った |
| 品質ゲート | 合格 | format:check、lint、check:read-only、typecheck、test:coverage、build、test:e2e、変更Markdownのmarkdownlintを実施した |

Critical と High の指摘はない。全E2Eの実行では、既存の更新待ちに関する3シナリオがタイミングで失敗したが、各シナリオを単独で再実行して合格した。実装に関係する新規E2Eは8件すべて合格した。

## 確かめ直したあとの Analyze(2026-12-27)

| 重要度 | 指摘 | 対応 |
| --- | --- | --- |
| Medium | 製品の記述は「PR/MR から案件の全部に戻せる」とするが、PR/MR の画面に戻る道がなかった | 「PR/MR だけを見せています」と「案件の全部を見る」を出した。ユニットと E2E で確かめる |
| Medium | 閉じたナビゲーションの開くボタンの文字が、狭い列で1字ずつ折り返して読めなかった | 記号(»)にし、名前は読み上げとツールチップで伝える |
| Low | 更新の要求の本文に、画面だけの `pulls` が入っていた(サーバーは読まない) | 送らないようにした(docs/画面構成.md のとおり) |
| Low | E2E の全体で、更新の終わりを待つところが時々時間切れになる | main でも起きるので、この機能の外の Issue #116 にした。落ちた E2E と、この機能の E2E は、3回ずつ繰り返して通った |

Critical と High の指摘はない。
