# Feature Specification: Web の課題の画面の見せ方の切り替え(web-task-views)

**Feature Branch**: `feature/web-task-views`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Web の課題の画面に、ガントチャート、バーンダウンチャート、イナズマ線、PR と MR の札と枝、
サービスを隠す、見せ方の切り替えを移す(014)。013 で一覧だけにした課題の画面を、拡張機能と同じ見せ方にそろえ、拡張機能を消せるようにする。"

製品が何をするかは、次の製品の記述が正である。この機能では変えない。作り方は [docs/](../../docs/README.md) に従い、この文書には書かない。

- [docs/機能-見せ方の切り替え.md](../../docs/機能-見せ方の切り替え.md)
- [docs/機能-課題の絞り込み.md](../../docs/機能-課題の絞り込み.md) のうち、日付の範囲の2つのシナリオのガントチャートの分

特に、次の作り方の文書が、この機能の土台になる。

- [docs/画面構成.md](../../docs/画面構成.md)(課題の画面のガント、一覧の札、バーンダウンチャート、イナズマ線、枝、日付の範囲)
- [docs/データ構造.md](../../docs/データ構造.md)(タスクのつながり、PR と MR の状態)

この機能は、[013](../013-web-task-board/spec.md)(課題の画面の一覧、更新、日付の範囲、リンクのコピー)の上に載る。

E2E のテストの名前は、次のシナリオの id にそろえる。

| id | 内容 |
| --- | --- |
| `switch-task-view/switch-between-gantt-and-list` | ガントチャートと一覧を切り替える |
| `switch-task-view/hide-a-service` | サービスを隠す |
| `switch-task-view/list-pull-requests-only` | PR と MR を一覧だけで見る |
| `switch-task-view/see-delays-with-lightning-line` | 遅れをイナズマ線で見る |
| `switch-task-view/see-pull-request-states-at-a-glance` | PR の状態をひと目で見る |
| `switch-task-view/see-pull-requests-under-their-tasks` | 課題の下に PR を枝で見る |
| `switch-task-view/filter-and-sort-by-pull-request-states` | PR を状態の札で絞り込み、並び替える |
| `switch-task-view/see-burndown-chart` | 残りの課題の減り方をバーンダウンチャートで見る |

日付の範囲の2つのシナリオ(`filter-tasks/filter-by-date-range`、`filter-tasks/move-date-range`)は、013 の E2E に、
ガントチャートの横軸の確かめを足す。

## Clarifications

### Session 2026-12-27

(clarify で埋める)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - ガントチャートで期限の重なりを見る (Priority: P1)

利用者が、課題の画面でガントチャートを選ぶ。課題が、日付の範囲を横軸にした期間の棒で並び、つながった開いている PR と MR が、
課題の下に枝の行で出る。今日の縦線に、遅れを示すイナズマ線が重なる。

**Why this priority**: どの課題の期限が迫っているかを一目で見ることが、課題の画面のねらいのため。

**Independent Test**: 控えに課題と PR のある案件でガントチャートを選び、棒、枝、イナズマ線、日付の範囲の横軸が決まりのとおりであることを確かめる。

**Acceptance Scenarios**:

1. **Given** 課題と PR のある案件, **When** ガントチャートと一覧を切り替える, **Then** 同じ課題がそれぞれの形で出て、切り替えで取りに行かない(`switch-task-view/switch-between-gantt-and-list`)
2. **Given** 課題につながった開いている PR, **When** ガントチャートを見る, **Then** 課題の下に枝の行で出る(`switch-task-view/see-pull-requests-under-their-tasks`)
3. **Given** つながらない PR とマージ済みの PR, **When** ガントチャートを見る, **Then** 一覧にあることと数が伝わる(`switch-task-view/list-pull-requests-only`)
4. **Given** 期限が過ぎた未完了の課題, **When** ガントチャートを見る, **Then** イナズマ線が左に曲がり、遅れの日数が出る。線は切り替えられる(`switch-task-view/see-delays-with-lightning-line`)
5. **Given** ガントチャート, **When** 日付の範囲を動かす, **Then** 横軸がその範囲の日になる(`filter-tasks/filter-by-date-range`、`filter-tasks/move-date-range`)

---

### User Story 2 - PR と MR の状態を札で見て、絞り、並べる (Priority: P1)

利用者が、一覧とガントの枝で、開いている PR と MR の下書き、承認、CI、競合の札を見る。一覧では、札で絞り、札の順に並べる。

**Why this priority**: 困っている PR と MR から対応するため。

**Independent Test**: 状態の違う PR と MR の札、札の絞り込みと並びが、決まりのとおりであることを確かめる。

**Acceptance Scenarios**:

1. **Given** 開いている PR と MR, **When** 一覧とガントを見る, **Then** 札が題名の右に出て、枝の行は2つまでと「+n」(`switch-task-view/see-pull-request-states-at-a-glance`)
2. **Given** 一覧, **When** 札で絞り、札の順に並べる, **Then** 選んだ札の PR と MR だけが、困っているものから並ぶ(`switch-task-view/filter-and-sort-by-pull-request-states`)

---

### User Story 3 - サービスを隠す (Priority: P2)

利用者が、サービスの印を外すと、そのサービスの課題が、どの見せ方からも消える。

**Why this priority**: 013 で一覧には入ったが、ガントとバーンダウンにも効かせる。

**Acceptance Scenarios**:

1. **Given** 複数のサービスの案件, **When** サービスの印を外す, **Then** そのサービスの課題と、ガントの PR と MR の案内の件数が消える(`switch-task-view/hide-a-service`)

---

### User Story 4 - バーンダウンチャートで残りの減り方を見る (Priority: P2)

利用者が、バーンダウンチャートを選ぶと、期間の各日の残りの課題の件数が、理想の線と並んで出る。

**Acceptance Scenarios**:

1. **Given** 開始日、期限、完了日のある課題, **When** バーンダウンチャートを選ぶ, **Then** 実線と理想の線が決まりのとおりに出る(`switch-task-view/see-burndown-chart`)

---

### Edge Cases

- 期限のある課題がないとき、期間が3,660日を超えるときは、バーンダウンチャートの代わりに理由が出る。
- 日付の範囲は、バーンダウンチャートの期間を変えない。
- 今日が日付の範囲の外にあるとき、イナズマ線の点は端に置く。
- 枝の行の札が3つ以上あるとき、全部はツールチップと読み上げの名前で分かる。
- 見せ方、イナズマ線の切り替え、札の絞り込みと並びは保存せず、ページを開き直すと既定に戻る。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: システムは、課題の画面で、ガントチャート、一覧、バーンダウンチャートを切り替えられなければならない(MUST)。切り替えで管理ツールへ取りに行ってはならない(MUST NOT)。
- **FR-002**: システムは、ガントチャートの横軸を、日付の範囲の日にしなければならない(MUST)。
- **FR-003**: システムは、ガントチャートで、つながった開いている PR と MR を、課題の下に枝の行で出さなければならない(MUST)。枝にならない PR と MR の数を伝えなければならない(MUST)。
- **FR-004**: システムは、ガントチャートに、今日の縦線とイナズマ線を重ね、線の表示を切り替えられなければならない(MUST)。
- **FR-005**: システムは、開いている PR と MR に、下書き、承認、CI、競合、不明の札を、一覧の行とガントの枝の行に出さなければならない(MUST)。
- **FR-006**: システムは、一覧で、札による絞り込みと、札の順の並び替えができなければならない(MUST)。
- **FR-007**: システムは、サービスの印を、ガントチャート、一覧、バーンダウンチャートのすべてに効かせなければならない(MUST)。
- **FR-008**: システムは、バーンダウンチャートを、docs の期間と残りの決まりで出さなければならない(MUST)。日付の範囲で期間を変えてはならない(MUST NOT)。
- **FR-009**: システムは、札とチャートの色を、docs のコントラストの決まりで、明るいテーマと暗いテーマの両方で満たさなければならない(MUST)。
- **FR-010**: システムは、見せ方の状態を保存してはならない(MUST NOT)。ページを開き直すと、ガントチャート、イナズマ線あり、絞り込みなし、期限の順に戻す。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 見せ方、サービスの印、イナズマ線、札の絞り込みを切り替えている間に、外部サービスへの要求は0件である。
- **SC-002**: 拡張機能の `switch-task-view` の8つの E2E と同じ id の E2E が、Web で通る。
- **SC-003**: 札の文字と塗りのコントラスト比は、明るいテーマと暗いテーマの両方で 4.5:1 以上である。

## Assumptions

- 期間、残り、イナズマ線、札、枝の決め方は、拡張機能の `src/core/`(`gantt.ts`、`burndown.ts`、`lightning.ts`、`tags.ts`、`branches.ts`)を使う。
- 検索ボックス(キーワードの札で絞る)は、この機能に入れない。検索の機能で、タグとマイルストーンの取得とあわせて足す。
- 同じ id の拡張機能の E2E は、Web の E2E が通ったあとで消す。拡張機能のコードは、廃止の機能まで残す。
