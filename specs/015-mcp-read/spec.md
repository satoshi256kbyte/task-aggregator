# Feature Specification: MCP で案件と課題を読む(mcp-read)

**Feature Branch**: `feature/mcp-read`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "AI のクライアントが、MCP で、集約した案件と課題を読めるようにする(015)。
拡張機能の廃止の前に、Web アプリの土台(011)にある MCP の入口を作る。"

製品が何をするかは、次の製品の記述が正である。この機能では変えない。作り方は [docs/](../../docs/README.md) に従い、この文書には書かない。

- [docs/機能-MCPで読む.md](../../docs/機能-MCPで読む.md)(設計の PR で、担当者、マイルストーン、タグで絞るシナリオを足す。Q1)

特に、次の作り方の文書が、この機能の土台になる。

- [docs/MCP.md](../../docs/MCP.md)(トランスポート、4つのツールと入出力、import の境界)
- [docs/全体構成.md](../../docs/全体構成.md)(`/mcp` の処理の順、`src/mcp/` の依存の向き)
- [docs/セキュリティ.md](../../docs/セキュリティ.md)(Host と Origin の検査、認証スロット、MCP の読み取りだけの決まり)
- [docs/品質.md](../../docs/品質.md)(MCP のページ送りのプロパティテスト、MCP の E2E)

この機能は、[011](../011-container-web-foundation/spec.md)(コンテナと Hono の土台)と、
[013](../013-web-task-board/spec.md)(SQLite の控え)の上に載る。

E2E のテストの名前は、次のシナリオの id にそろえる。

| id | 内容 |
| --- | --- |
| `read-with-mcp/read-project-tasks` | AI が案件の課題を読む |
| `read-with-mcp/filter-tasks-by-keywords` | AI が担当者、マイルストーン、タグで絞って読む |
| `read-with-mcp/refuse-changing-settings` | AI からは設定を変えられない |

## Clarifications

### Session 2026-12-27

- Q1: `list_tasks` で、担当者、マイルストーン、タグでも絞れるようにするか? / Recommended: A /
  Options: A 入れない(docs のまま)、B 入れる(画面の検索ボックスと同じ決まりで絞る)
  → B(2026-12-27、利用者が選んだ)。製品の記述にシナリオを足す設計の PR を出す
- `docs/MCP.md` の担当が1人分(`assigneeName`)のままだった。設計 PR #87 で担当者を全員持つことにしたので、
  全員の名前(`assigneeNames`)にそろえる設計の PR を出す(問いにしなかった)

docs で決まっていて、問いにしなかったこと:

- トランスポートは Streamable HTTP だけで、`/mcp` に置き、セッションを持たない。stdio は使わない(docs/MCP.md)
- ツールは `list_projects`、`list_tasks`、`get_task`、`get_source_status` の4つだけ。設定を変えるツールと、更新を起こすツールは置かない
- `list_tasks` の `limit` の既定と上限は200で、続きは `cursor` で取る。並びは画面と同じ
- Host と Origin の検査と認証スロットは、`/api` と同じものを `/mcp` の前に置く
- `src/mcp/` は、`db` の読む関数、`core`、`config` だけを import できる(ESLint の `no-restricted-imports`)

### 設計書への反映

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| docs/機能-MCPで読む.md(製品の記述) | ねらい、シナリオ | 担当者、マイルストーン、タグで絞るシナリオ `read-with-mcp/filter-tasks-by-keywords` を足す(Q1) | design/mcp-keyword-filter | push 待ち |
| docs/MCP.md | ツール | `list_tasks` の入力に、担当者、マイルストーン、タグを足す(Q1) | design/mcp-keyword-filter | push 待ち |
| docs/MCP.md、docs/画面構成.md | ツール、`GET /api/state` | 担当を全員の名前 `assigneeNames` にそろえる | design/mcp-assignee-names | push 待ち |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - AI が案件の課題を読む (Priority: P1)

AI のクライアントが、MCP で、案件の一覧と、1つの案件の課題を読む。画面と同じ、前回取った内容が返り、
前回取った時刻と、取得元ごとのエラーも返る。

**Why this priority**: 画面を開かずに、AI から集約した課題を読めるようにすることが、この機能のねらいのため。

**Independent Test**: 控えに課題のある案件を、MCP のクライアントとして読み、画面と同じ課題と、取った時刻とエラーが返り、
管理ツールへの要求が0件であることを確かめる。

**Acceptance Scenarios**:

1. **Given** 控えに課題のある案件, **When** AI のクライアントが案件の一覧と案件の課題を読む, **Then** 画面と同じ課題が同じ並びで返り、
   前回取った時刻と取得元ごとのエラーも返る。管理ツールへは取りに行かない(`read-with-mcp/read-project-tasks`)
2. **Given** 200件を超える課題のある案件, **When** 続きを `cursor` でたどる, **Then** 全件が重なりなく、ちょうど1回ずつ返る
3. **Given** 課題の `id`, **When** 1件を読む, **Then** その課題だけが返る。ない `id` なら、ないことが分かる
4. **Given** 担当者、マイルストーン、タグのある課題, **When** 担当者とタグを指定して読む, **Then** 画面の検索ボックスと同じ決まりで
   絞った課題が返る。担当者は名寄せしたあとの名前で当てはめる(`read-with-mcp/filter-tasks-by-keywords`)

---

### User Story 2 - AI からは設定を変えられない (Priority: P1)

AI のクライアントが、案件、取得元、トークンの割り当て、担当者の対応表を変えようとしても、MCP にはその手段がない。

**Why this priority**: 設定を変えられるのは Web 画面だけ、という constitution の決まり(原則 VI)を守るため。

**Independent Test**: MCP のクライアントとしてツールの一覧を取り、書き込みのツールと更新を起こすツールがないことと、
読んだあとも設定と控えが変わらないことを確かめる。

**Acceptance Scenarios**:

1. **Given** MCP のクライアント, **When** ツールの一覧を取る, **Then** 読み取りの4つのツールだけがあり、
   設定を変えるツールも更新を起こすツールもない(`read-with-mcp/refuse-changing-settings`)
2. **Given** 一覧にないツールの名前, **When** 呼ぶ, **Then** 断られ、設定も控えも変わらない

---

### Edge Cases

- 一度も取っていない取得元は、取った時刻が空として返り、課題は0件。
- 知らない案件、知らない取得元、知らないサービスを指定したら、ないことが分かる。
- `limit` が上限の200を超えるとき、0以下のとき、数でないときは、断る。
- 壊れた、または別の案件の `cursor` は、断る。
- 出力に、トークンの値、URL のクエリ、CSV のファイルの場所を入れない。
- 課題の題名などの外から来た文字は、構造化した値として返し、メッセージの文の中に混ぜない。
- 許していない Host か Origin からの `/mcp` への要求は、`/api` と同じく断る。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: システムは、`/mcp` に、Streamable HTTP の MCP のサーバーを、セッションを持たずに出さなければならない(MUST)。
- **FR-002**: システムは、`list_projects`、`list_tasks`、`get_task`、`get_source_status` の4つの読み取りのツールだけを出さなければならない(MUST)。
  設定を変えるツールと、更新や全部取り直しや外部サービスへの要求を起こすツールを出してはならない(MUST NOT)。
- **FR-003**: システムは、`list_tasks` で、画面と同じ並びの課題を、`limit`(既定と上限200)と `cursor` で返さなければならない(MUST)。
- **FR-004**: システムは、課題とあわせて、取得元ごとの前回取った時刻とエラーを返さなければならない(MUST)。
- **FR-005**: システムは、MCP の出力に、トークンの値、URL のクエリ、CSV のファイルの場所を入れてはならない(MUST NOT)。
- **FR-006**: システムは、`/mcp` に、`/api` と同じ Host と Origin の検査と認証スロットを効かせなければならない(MUST)。
- **FR-007**: システムは、MCP のコードから、`db` の書く関数と `adapters` を使えないように、静的な検査で止めなければならない(MUST)。
- **FR-008**: システムは、ツールの入力を、型と上限で検査し、外れた入力を断らなければならない(MUST)。
- **FR-009**: システムは、`list_tasks` で、担当者(名寄せしたあと)、マイルストーン、タグの値の配列で課題を絞らなければならない(MUST)。
  当てはまりは、画面の検索ボックスと同じ決まり(違う種類はすべて、同じ種類はどれか、大文字と小文字を区別しない)にする。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: MCP のツールを呼んでいる間に、外部サービスへの要求は0件で、設定と控えは1バイトも変わらない。
- **SC-002**: どんな件数でも、`cursor` をたどると、全件が重なりなく、ちょうど1回ずつ出る(プロパティテスト)。
- **SC-003**: 3つのシナリオの E2E が、MCP のクライアントから通る。

## Assumptions

- MCP の SDK は `@modelcontextprotocol/sdk`(docs/技術スタック.md)。バージョンは plan で、いまの最新を確かめて決める。
- 課題の並びと名寄せは、画面と同じ `src/core/` と `src/server/` の読む関数を使う。
- 拡張機能の廃止は、この機能に入れない。次の機能で行う。
