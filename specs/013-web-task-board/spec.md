# Feature Specification: Web の課題の画面(表示、更新、全部取り直し)(web-task-board)

**Feature Branch**: `feature/web-task-board`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "VS Code の拡張機能にある課題の画面を、コンテナで動く Web アプリに移す(013)。
課題の控えを SQLite に入れ、案件の一覧から案件、サービス、取得元を選んで課題を見て、更新と全部取り直しで取りに行けるようにする。"

製品が何をするかは、次の製品の記述が正である。この機能では変えない。作り方は [docs/](../../docs/README.md) に従い、この文書には書かない。

- [docs/機能-案件の課題の表示.md](../../docs/機能-案件の課題の表示.md)
- [docs/機能-案件の課題の更新.md](../../docs/機能-案件の課題の更新.md)
- [docs/機能-課題の全部の取り直し.md](../../docs/機能-課題の全部の取り直し.md)
- [docs/機能-元の課題を開く.md](../../docs/機能-元の課題を開く.md)
- [docs/機能-課題のリンクのコピー.md](../../docs/機能-課題のリンクのコピー.md)(設計 PR #89)
- [docs/機能-課題の絞り込み.md](../../docs/機能-課題の絞り込み.md) のうち、日付の範囲の2つのシナリオ(設計 PR #88)

特に、次の作り方の文書が、この機能の土台になる。

- [docs/データ構造.md](../../docs/データ構造.md)(控えの SQLite のテーブル、共通のタスク、控えの統合の決まり)
- [docs/全体構成.md](../../docs/全体構成.md)(更新と全部取り直しの流れ、失敗の扱い)
- [docs/外部API.md](../../docs/外部API.md)(3つのサービスの取り方、上限、呼び先の上書き)
- [docs/画面構成.md](../../docs/画面構成.md)(ナビゲーション、課題の画面、`GET /api/state`、`POST /api/refresh`、`POST /api/refetch`)
- [docs/セキュリティ.md](../../docs/セキュリティ.md)(トークン、通信先、元の課題を開くリンクの条件)

この機能は、[011](../011-container-web-foundation/spec.md)(土台)と [012](../012-settings-screen/spec.md)(設定の画面)の上に載る。

E2E のテストの名前は、次のシナリオの id にそろえる。

| id | 内容 |
| --- | --- |
| `view-project-tasks/view-all-services-of-a-project` | 案件の全サービスの課題を見る |
| `view-project-tasks/view-one-service-of-a-project` | 案件の1つのサービスの課題だけを見る |
| `view-project-tasks/view-one-connection-of-a-project` | 案件の1つの取得元の課題だけを見る |
| `view-project-tasks/view-a-project-never-refreshed` | 一度も更新していない案件を見る |
| `view-project-tasks/view-a-project-without-connections` | 取得元のない案件を見る |
| `refresh-project-tasks/refresh-changed-tasks` | 前回から変わった課題を取る |
| `refresh-project-tasks/keep-tasks-when-a-service-fails` | 失敗した取得元の課題を残す |
| `refresh-project-tasks/stop-before-all-changes-arrive` | ページの上限で止まる |
| `refresh-project-tasks/read-comments-in-batches` | コメントをまとめて読む |
| `refresh-project-tasks/refresh-pull-request-states` | PR と MR の状態を読み直す |
| `refresh-project-tasks/refresh-with-a-project-token` | 案件ごとのトークンで取る |
| `refresh-project-tasks/refresh-from-a-backlog-csv` | Backlog の CSV から取る |
| `refetch-all-tasks/refetch-every-task` | 全部取り直す |
| `refetch-all-tasks/refetch-in-several-rounds` | 何回かに分けて取り直す |
| `refetch-all-tasks/keep-tasks-when-a-refetch-fails` | 取り直しに失敗した取得元を残す |
| `open-original-task/open-a-task-in-its-service` | 元の課題を開く |
| `refresh-project-tasks/refresh-in-background` | 裏で更新する |
| `refresh-project-tasks/redraw-after-refresh` | 更新が終わったら描き直すかを確かめる |
| `refresh-project-tasks/postpone-redraw` | 描き直しをあとにする |
| `refetch-all-tasks/refetch-in-background` | 裏で全部取り直す |
| `filter-tasks/filter-by-date-range` | 日付の範囲で絞る |
| `filter-tasks/move-date-range` | 日付の範囲を前後へ動かす |
| `copy-task-links/copy-one-link` | 1件のリンクをコピーする |
| `copy-task-links/copy-selected-links` | 選んだ課題のリンクをまとめてコピーする |
| `copy-task-links/select-all-visible` | 見えている課題をすべて選ぶ |
| `copy-task-links/drop-hidden-selection` | 見えなくなった課題の選択が外れる |
| `copy-task-links/skip-tasks-without-link` | リンクのない課題を飛ばす |
| `copy-task-links/copy-failed` | コピーできなかったとき |

## Clarifications

### Session 2026-12-26

- Q1: この機能の課題の画面は、一覧だけにするか? / Options: A 一覧だけ(ガントチャートなどは次の機能)、B 一覧とガントチャート
  → A(2026-12-26、利用者が選んだ)。ガントチャート、バーンダウンチャート、イナズマ線、PR と MR の札の表示と絞り込みは、見せ方の切り替えの機能で足す
- Q2: 全部取り直すのボタンは、どこに置くか? `docs/画面構成.md` の「課題の画面」の上の帯の表に、全部取り直すがない / Recommended: A /
  Options: A 課題の画面の上の帯に、更新ボタンと並べて置く、B 設定の画面に置く
  → A(2026-12-26、既定の推奨を採用。利用者の確認待ち)。全部の案件を取り直すことは、ボタンの文で分かるようにする。
  上の帯の表に足す設計 PR が要る(下の「設計書への反映」)
- Q3: 更新は、要求の中で終わるまで待つか、裏で進めて画面が問い合わせるか? / Recommended: A /
  Options: A 要求の中で終わるまで待ち、新しい状態を返す(docs の `POST /api/refresh` のとおり)、B 裏で進め、画面が問い合わせる
  → B(2026-12-26、利用者が選んだ。設計 PR #90)。更新、全部取り直し、CSV の読み込み、取ったあとの数え直しを裏で進め、
  始めたら 202 を返す。画面は更新中のあいだだけ `GET /api/refresh` を問い合わせ、終わって課題が変わっていれば、描き直すかを確かめる
- Q4: E2E で、GitHub と GitLab の偽のサーバーへは、どう向けるか? / Recommended: A /
  Options: A 呼び先の上書きの環境変数(`docs/外部API.md` の「呼び先の上書き」)で、127.0.0.1 の偽のサーバーへ向ける、B 取得元の URL に偽のサーバーのホストを書く
  → A(2026-12-26、既定の推奨を採用。利用者の確認待ち)。既存の `test/fake-api/server.ts` を使い回す
- Q5: 担当者とマイルストーンは、最初の1つだけ持つか、すべて持つか? / Options: A 最初の1つ、B すべて(縦持ちの表)
  → B(2026-12-26、利用者が選んだ。設計 PR #87)。一覧の担当の列には、名寄せした名前をすべて出す。
  マイルストーンの表も作るが、値は検索の機能で入れる
- Q6: 日付の範囲とリンクのコピーを、この機能に入れるか? / Recommended: A / Options: A 一覧の分だけ入れる、B 次の機能に回す
  → A(2026-12-26、利用者が承認した設計 PR #88、#89 の推奨)。日付の範囲は一覧に効かせ、ガントチャートの分は見せ方の切り替えの機能で足す。
  検索ボックスは入れない

### 設計書への反映

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| `docs/画面構成.md` | 課題の画面(上の帯) | 上の帯に「全部取り直す」のボタンを足す。全部の案件を取り直すことが文で分かるようにする | #82 | pr-open |
| 製品の記述と `docs/` | 担当者とマイルストーン | すべて持つ(Q5) | #87 | pr-open |
| 製品の記述と `docs/` | 日付の範囲 | 日付の範囲で絞り、前後へ動かす(Q6) | #88 | pr-open |
| 製品の記述と `docs/` | リンクのコピー | `[題名](URL)` の形でコピーする(Q6) | #89 | pr-open |
| 製品の記述と `docs/` | 更新を裏で進める | 202 と `GET /api/refresh`、描き直すかの確認(Q3) | #90 | pr-open |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 案件を選んで、前回取った課題を見る (Priority: P1)

利用者が、ナビゲーションの案件、サービス、取得元のどれかを選ぶ。前回取った課題が、サービスを混ぜて、完了していないものが先、
その中で期限の近い順に並ぶ。画面を開いただけでは、管理ツールへ取りに行かない。

**Why this priority**: 課題を見ることが、この製品の中心のため。

**Independent Test**: 控えに課題のある案件で、案件、サービス、取得元を選び、並びと絞りが決まりのとおりで、外部への要求が0件であることを確かめる。

**Acceptance Scenarios**:

1. **Given** 控えに課題のある案件, **When** 案件を選ぶ, **Then** 全サービスの課題が、決まりの並びで出て、最後に取った時刻が分かる(`view-project-tasks/view-all-services-of-a-project`)
2. **Given** 同じ案件, **When** サービスを選ぶ, **Then** そのサービスの課題だけが出る(`view-project-tasks/view-one-service-of-a-project`)
3. **Given** 同じ案件, **When** 取得元を選ぶ, **Then** その取得元の課題だけが出て、案件の全部に戻せる(`view-project-tasks/view-one-connection-of-a-project`)
4. **Given** 一度も更新していない案件, **When** 選ぶ, **Then** 空の画面と、更新を押すよう伝える文が出る(`view-project-tasks/view-a-project-never-refreshed`)
5. **Given** 取得元のない案件, **When** 案件の一覧を開く, **Then** その案件は出ず、どの案件の取得元が足りないかが伝わる(`view-project-tasks/view-a-project-without-connections`)
6. **Given** 期限が範囲の前で終わっていない課題と、範囲の外の課題, **When** 課題の画面を開く, **Then** 今日の14日前から28日後までにかかる課題と、終わっていない遅れた課題が出る(`filter-tasks/filter-by-date-range`)
7. **Given** 同じ画面, **When** 「次へ」「前へ」「今日」を選ぶ, **Then** 範囲が幅のままずれ、「今日」で既定に戻る(`filter-tasks/move-date-range`)

---

### User Story 2 - 更新を押して、変わった課題だけを取る (Priority: P1)

利用者が更新を押すと、見せている範囲の取得元から、前回から変わった課題だけを取り、控えに統合して見せる。
失敗した取得元は前回の課題を残し、何が起きたかを伝える。

**Why this priority**: 課題を新しくできなければ、画面は古いままで、使えないため。

**Independent Test**: 偽のサーバーと Backlog の CSV を取得元にして更新を押し、変わった課題だけが取られ、控えに統合され、失敗した取得元の課題が残ることを確かめる。

**Acceptance Scenarios**:

1. **Given** 控えに課題のある案件, **When** 更新を押す, **Then** 前回から変わった課題だけが取られ、画面に反映される(`refresh-project-tasks/refresh-changed-tasks`)
2. **Given** 1つの取得元が失敗する, **When** 更新を押す, **Then** その取得元の課題は前回のまま残り、失敗が伝わる(`refresh-project-tasks/keep-tasks-when-a-service-fails`)
3. **Given** 1回の取得のページの上限を超える変更, **When** 更新を押す, **Then** 取れた分が反映され、取りきれていないことが伝わる(`refresh-project-tasks/stop-before-all-changes-arrive`)
4. **Given** コメントにつながりの参照がある, **When** 更新を押す, **Then** コメントをまとめて読み、つながりが付く(`refresh-project-tasks/read-comments-in-batches`)
5. **Given** 開いている PR と MR, **When** 更新を押す, **Then** 承認、CI、競合の状態が読み直される(`refresh-project-tasks/refresh-pull-request-states`)
6. **Given** キーのある案件, **When** 更新を押す, **Then** 案件ごとのトークンが使われる(`refresh-project-tasks/refresh-with-a-project-token`)
7. **Given** Backlog の CSV を書いた取得元, **When** 更新を押す, **Then** CSV の課題が取られる(`refresh-project-tasks/refresh-from-a-backlog-csv`)
8. **Given** 返事の遅い偽のサーバー, **When** 更新を押す, **Then** 処理中の印と終わった取得元の数が出て、前の内容のまま操作でき、更新と全部取り直すは押せない(`refresh-project-tasks/refresh-in-background`)
9. **Given** 課題の変わる更新, **When** 更新が終わる, **Then** 描き直すかを確かめ、描き直すと新しい内容が出て、日付の範囲と選択は残る。変わらなければ確かめない(`refresh-project-tasks/redraw-after-refresh`)
10. **Given** 描き直すかの確認, **When** あとでを選ぶ, **Then** 前の内容のまま「描き直す」が残り、選ぶか開き直すと新しい内容が出る(`refresh-project-tasks/postpone-redraw`)

---

### User Story 3 - 全部取り直して、消えた課題を片付ける (Priority: P2)

利用者が全部取り直すを選ぶと、前回の内容を使わずに取り直し、最後まで届いたら、消えた課題を控えから外す。
上限で止まったときは、何回かに分けて続きから取れる。

**Why this priority**: 変わった課題だけを取る更新では、消えた課題が残るため。毎日は使わないので P2。

**Independent Test**: 偽のサーバーで課題を1件消してから全部取り直し、控えから外れることと、上限で止まったときに続きから取れることを確かめる。

**Acceptance Scenarios**:

1. **Given** 元のサービスで消えた課題が控えにある, **When** 全部取り直す, **Then** その課題が控えから外れる(`refetch-all-tasks/refetch-every-task`)
2. **Given** 1回では取りきれない数の課題, **When** 何回か全部取り直す, **Then** 続きから取り、最後には1回で全部取ったときと同じになる(`refetch-all-tasks/refetch-in-several-rounds`)
3. **Given** 1つの取得元が失敗する, **When** 全部取り直す, **Then** その取得元の課題は残る(`refetch-all-tasks/keep-tasks-when-a-refetch-fails`)
4. **Given** 返事の遅い偽のサーバー, **When** 全部取り直す, **Then** 更新と同じく裏で進み、終わったら描き直すかを確かめる(`refetch-all-tasks/refetch-in-background`)

---

### User Story 4 - 元の課題を開く (Priority: P2)

利用者が課題の題名を選ぶと、元のサービスの課題のページが、ブラウザの新しいタブで開く。

**Why this priority**: 詳しく見たり直したりするのは、元のサービスで行うため。

**Independent Test**: 課題の題名のリンクが、条件を満たす URL のときだけあり、新しいタブで開くことを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題の画面, **When** 課題の題名を選ぶ, **Then** 元のサービスのページが新しいタブで開く(`open-original-task/open-a-task-in-its-service`)

---

### User Story 5 - 課題のリンクをコピーする (Priority: P2)

利用者が、一覧の行から1件の、または選んだ課題のリンクを、`[題名](URL)` の形でコピーする。

**Why this priority**: チャットや議事録へ課題を貼るときに、手で組み立てずに済ませるため。見ることと更新の次に使う。

**Independent Test**: 一覧で1件と複数をコピーし、クリップボードの文字が決まりの形と並びであり、見えない課題とリンクのない課題が入らないことを確かめる。

**Acceptance Scenarios**:

1. **Given** 一覧, **When** 行のリンクのコピーを選ぶ, **Then** `[題名](URL)` の1行がコピーされ、知らせが出る(`copy-task-links/copy-one-link`)
2. **Given** 一覧, **When** 課題をいくつか選んでまとめてコピーする, **Then** 一覧の順の `- [題名](URL)` の行がコピーされる(`copy-task-links/copy-selected-links`)
3. **Given** 日付の範囲で絞った一覧, **When** 見えている課題をすべて選ぶ, **Then** 見えている課題だけが選ばれる(`copy-task-links/select-all-visible`)
4. **Given** 課題を選んだ一覧, **When** 日付の範囲を変える, **Then** 見えなくなった課題の選択が外れる(`copy-task-links/drop-hidden-selection`)
5. **Given** `openUrl` のない課題を含む選択, **When** まとめてコピーする, **Then** リンクのある課題だけがコピーされ、飛ばした件数が分かる(`copy-task-links/skip-tasks-without-link`)
6. **Given** クリップボードを受け付けないブラウザ, **When** コピーする, **Then** できなかったことが分かり、選択は残る(`copy-task-links/copy-failed`)

---

### Edge Cases

- 更新中にもう一度更新か全部取り直しを押したときは、2回目は受け付けない。ほかのタブで始めた更新も、処理中の印で分かる。
- 更新中にページを閉じても、更新は最後まで進む。コンテナを止めたら、その回は途中で終わり、取得元ごとに保存済みの分だけが残る。
- 範囲の始まりを終わりより後にする値は受け付けない。開始日も期限もない課題は、日付の範囲にかかわらず出る。
- 題名に `[`、`]`、`\`、改行を含む課題のリンクも、Markdown の形が崩れない。
- コンテナを作り直しても、控えは残る(SQLite の同じボリューム)。
- 控えの形を変えるマイグレーションのあとは、控えを作り直し、全部取り直すよう伝える。この機能の `0002` は控えを初めて作るだけなので、伝える文は出ない。
- 設定から消えた取得元の控えは、すぐには消さず、次に更新か全部取り直しで控えを保存するときに消える。
- トークンの環境変数がない取得元は、取りに行かず、足りないことを伝える。
- 元の課題の URL が条件に合わないタスクは、リンクにしない。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: システムは、課題の控えを、011 の SQLite の保存先に、取得元ごとに保存しなければならない(MUST)。本文とコメントの文は保存してはならない(MUST NOT)。
- **FR-002**: システムは、ナビゲーションに案件、サービス、取得元を並べ、選んだ範囲の課題を、控えから見せなければならない(MUST)。
- **FR-003**: システムは、画面を開いたとき、範囲を選んだとき、起動したときに、管理ツールへ取りに行ってはならない(MUST NOT)。
- **FR-004**: システムは、課題を、完了していないものを先に、その中で期限の近い順に並べなければならない(MUST)。
- **FR-005**: システムは、更新を押したとき、見せている範囲の取得元から、前回から変わった課題だけを取り、控えに統合しなければならない(MUST)。
- **FR-006**: システムは、全部取り直すを選んだとき、全部の案件の取得元を取り直し、最後まで届いた取得元では消えた課題を外さなければならない(MUST)。
- **FR-007**: システムは、1回の取得で取るページに上限を付け、上限で止まったときは、取りきれていないことを伝えなければならない(MUST)。
- **FR-008**: システムは、失敗した取得元の控えを前回のまま残し、失敗を取得元ごとに伝えなければならない(MUST)。伝える文に、トークンや URL のクエリを入れてはならない(MUST NOT)。
- **FR-009**: システムは、更新中にもう一度の更新か全部取り直しを受け付けてはならない(MUST NOT)。
- **FR-010**: システムは、外部サービスへの要求を、取得(読み取り)だけにしなければならない(MUST)。
- **FR-011**: システムは、元の課題を開くリンクを、条件を満たす URL のタスクにだけ付け、新しいタブで開かせなければならない(MUST)。
- **FR-012**: システムは、タスクの担当者をすべて持ち、012 の対応表で名寄せした名前で見せなければならない(MUST)。
- **FR-013**: システムは、課題とプルリクエスト、マージリクエストのつながりを、控えの参照から作り、画面へ送らなければならない(MUST)。参照そのものは送らない。
- **FR-014**: システムは、`GET /api/state`、`GET /api/refresh`、`POST /api/refresh`、`POST /api/refetch` を、011 の Host と Origin の検査と認証の場所の下に置かなければならない(MUST)。
- **FR-015**: システムは、更新と全部取り直しを裏で進め、始めたことをすぐに返し、処理中の印と終わった取得元の数を見せなければならない(MUST)。処理中も、前の内容で操作できなければならない(MUST)。
- **FR-016**: システムは、裏の処理が終わって課題が変わったときは、描き直すかを利用者に確かめてから描き直さなければならない(MUST)。描き直しでは、日付の範囲と選択を残さなければならない(MUST)。
- **FR-017**: システムは、一覧を日付の範囲で絞らなければならない(MUST)。既定は今日の14日前から28日後までで、前へ、次へ、今日で動かせなければならない(MUST)。
- **FR-018**: システムは、一覧の1件と、選んだ複数の課題のリンクを、`[題名](URL)` の形でコピーできなければならない(MUST)。
  見えていない課題と、`openUrl` のない課題のリンクは、コピーしてはならない(MUST NOT)。

### Key Entities *(include if feature involves data)*

- **控えの単位(取得元)**: 最後に取った時刻、取りきれたか、コメントを読んだところまで、全部取り直しの続き。
- **タスク**: 共通のタスクの形([docs/データ構造.md](../../docs/データ構造.md#共通のタスクtask))。担当者は複数持つ。本文とコメントの文は持たない。
- **更新の様子**: 更新中か、終わった取得元の数、控えの課題が変わった回数(`generation`)、前の回が終わった時刻、失敗した取得元。
- **つながりの参照**: 題名、本文、コメントから取り出した参照。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 画面を開き、範囲を切り替えている間に、外部サービスへの要求は0件である。
- **SC-002**: 更新のあと、控えに統合された課題は、コンテナを作り直しても100%読み戻せる。
- **SC-003**: 失敗した取得元があっても、その取得元の前回の課題は100%残る。
- **SC-004**: 何回かに分けた全部取り直しの結果は、1回で全部取ったときと同じになる。
- **SC-005**: 控えの保存先、画面の応答、ログのどこにも、テストで渡したトークンの値は1件も見つからない。
- **SC-006**: 更新中の間も、一覧の範囲の切り替えと日付の範囲の操作は、更新の終わりを待たずに反映される。
- **SC-007**: コピーした文字に、見えていない課題と `openUrl` のない課題のリンクは1件も入らない。

## Assumptions

- この機能の課題の画面は、一覧だけを出す(Q1)。ガントチャート、バーンダウンチャート、イナズマ線、PR と MR の札の表示と絞り込みは、
  見せ方の切り替えの機能(次の機能)で足す。一覧の列は [docs/画面構成.md](../../docs/画面構成.md#課題の画面) の「一覧」の行のとおりで、PR と MR の札の列は次の機能で足す
- 担当者の名寄せの一覧(`GET /api/assignees`)と、検索ボックスでの絞り込み、タグとマイルストーンの取得は、この機能に入れない。
  すべての担当者を、名寄せした名前で見せることだけを入れる(FR-012)。012 で残した「対応表を直すと課題の画面の担当がまとまる」の E2E は、この機能で書く。
- 控えのテーブルは、[docs/データ構造.md](../../docs/データ構造.md#控えsqlite) のとおり作る。担当者の表(`task_assignees`)は、この機能で書く。
  タグの表(`task_tags`)とマイルストーンの表(`task_milestones`)も作るが、値は検索の機能で入れる。
- 日付の範囲は、一覧にだけ効かせる。ガントチャートの横軸は、見せ方の切り替えの機能で足す(Q6)。
- 3つのサービスの取り方の論理(`src/core/`、`src/adapters/`)は、拡張機能のものを使う。拡張機能のコードは、廃止の機能まで残す。
- 既存の拡張機能の控え(`cache.json`)は、取り込まない。利用者は、更新か全部取り直しで取り直す。
- E2E の外部サービスは、Backlog は CSV、GitHub と GitLab は偽のサーバー([docs/品質.md](../../docs/品質.md))。偽のサーバーへは、呼び先の上書きの環境変数で向ける(Q4)。
- 更新と全部取り直しは、裏で進める(Q3)。処理の様子はプロセスの中に持ち、コンテナを止めると消える。
