# Feature Specification: VS Code 拡張機能をやめる(retire-extension)

**Feature Branch**: `feature/retire-extension`

**Created**: 2026-12-27

**Status**: Draft

**Input**: User description: "Web アプリ(011〜015)に機能を移し終えたので、VS Code の拡張機能をやめる(016)。
拡張機能のコード、ビルド、配布、E2E を消し、使う人と開発する人の説明を Web アプリにそろえる。"

製品が何をするかは、製品の記述([docs/製品の画面.md](../../docs/製品の画面.md)、`docs/機能-*.md`)が正である。この機能では変えない。
何をやめ、何に置き換えるかは、[docs/技術スタック.md](../../docs/技術スタック.md) の「廃止するもの」が決めている。

特に、次の作り方の文書が、この機能の土台になる。

- [docs/技術スタック.md](../../docs/技術スタック.md)(廃止するもの、作り直すもの、使い回すもの)
- [docs/コンテナ.md](../../docs/コンテナ.md)(配るのは Docker のイメージ)
- [docs/品質.md](../../docs/品質.md)(E2E は Playwright、品質ゲート)

E2E のテストの名前は、次のシナリオの id にそろえる。拡張機能の E2E しかない3つを、Web の E2E に移す。

| id | 内容 |
| --- | --- |
| `match-assignees/match-by-member-table` | 担当者の対応表で名寄せする |
| `match-assignees/match-by-similar-name` | 似た名前を名寄せする |
| `match-assignees/keep-unmatched-assignees-apart` | まとめない担当者を分けたままにする |

## Clarifications

### Session 2026-12-27

- Q1: 拡張機能の設定(`settings.json`)と控え(拡張機能の保存場所)を、Web アプリへ移す道具を作るか? /
  Options: A 作らない(Web アプリで設定を入れ直し、全部取り直す)、B 作る
  → A(2026-12-27、利用者が選んだ)。README に、入れ直しと全部取り直しの手順を書く
- Q2: 公開した `.vsix` の Release を残すか? / Options: A 残す、B 消す
  → B(2026-12-27、利用者が選んだ)。確かめたところ、GitHub の Release とタグは1つもない(`gh release list` が0件)。
  消すものはないので、`release` ワークフローと、README の `.vsix` の取り方を消すことで足りる

docs で決まっていて、問いにしなかったこと:

- 消すのは、VS Code の拡張機能 API を使うもの、`@types/vscode` と `engines.vscode`、`@vscode/vsce` と `.vsix` と `release` ワークフロー、
  ExTester、`settings.json` と拡張機能の保存場所と制限モード(docs/技術スタック.md「廃止するもの」)
- `core`、`adapters`、`config/env.ts`、Backlog の CSV を読む部分は、そのまま使う
- 拡張機能の E2E のうち、製品の記述にシナリオがないもの(フォルダーの設定、制限モード、別の場所への保存など)は、機能ごと消すので、移さない

### 設計書への反映

| 変える先 | 節 | 中身 | 設計の PR | 状態 |
| --- | --- | --- | --- | --- |
| (plan で決める) | - | - | - | - |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 使う人が Web アプリだけで使える (Priority: P1)

使う人が、README を読んで、Docker のイメージを起動し、ブラウザで課題を見る。VS Code の拡張機能を入れる手順はない。

**Why this priority**: 拡張機能をやめると、使う人の入口は Web アプリだけになるため。

**Independent Test**: README の手順だけで、イメージを起動し、案件を設定し、課題を更新して見られることを確かめる。

**Acceptance Scenarios**:

1. **Given** README, **When** 使う人が手順のとおりに進める, **Then** コンテナを起動し、設定の画面で案件を足し、課題の画面で課題を見られる。
   拡張機能を入れる手順と、`.vsix` の取り方は出てこない

---

### User Story 2 - 名寄せのシナリオを Web で確かめる (Priority: P1)

拡張機能の E2E にしかない名寄せの3つのシナリオを、Web の E2E で確かめる。

**Why this priority**: 拡張機能の E2E を消すと、この3つのシナリオを確かめるテストがなくなるため(constitution 原則 IV)。

**Acceptance Scenarios**:

1. **Given** 担当者の対応表, **When** 更新する, **Then** 表のとおりに名寄せされた名前で出る(`match-assignees/match-by-member-table`)
2. **Given** 似た名前の担当者, **When** 更新する, **Then** 1人にまとまり、ツールチップで元の表記が分かる(`match-assignees/match-by-similar-name`)
3. **Given** まとめない担当者, **When** 更新する, **Then** 別の人のまま出る(`match-assignees/keep-unmatched-assignees-apart`)

---

### User Story 3 - 開発する人が拡張機能のない構成で開発できる (Priority: P2)

開発する人が、拡張機能のビルド、E2E、配布のない構成で、品質ゲートを通す。

**Acceptance Scenarios**:

1. **Given** このリポジトリ, **When** 品質ゲートをすべて流す, **Then** 拡張機能のビルド、ExTester の E2E、`.vsix` を作る手順なしで通る
2. **Given** CI, **When** PR を出す, **Then** 拡張機能の E2E のジョブと `release` ワークフローがない

---

### Edge Cases

- 拡張機能だけが使っていた `src/` の部品を消しても、Web アプリと MCP の型の検査とテストが通る。
- 拡張機能の保存場所に控えや設定を持っていた使う人は、Web アプリで設定を入れ直し、全部取り直す(移す道具は作らない。Q1)。
- `.vsix` を配っていた Release はない(Q2)。`release` ワークフローを消したあと、新しい Release も作られない。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: システムは、VS Code の拡張機能のコード、ビルド、配布の手順を持ってはならない(MUST NOT)。
- **FR-002**: システムは、`docs/技術スタック.md` の「使い回すもの」を、Web アプリから使える形で残さなければならない(MUST)。
- **FR-003**: システムは、拡張機能の E2E にしかない製品のシナリオを、Web の E2E で確かめなければならない(MUST)。
- **FR-004**: システムは、README と CONTRIBUTING を、Web アプリとコンテナの使い方と開発のしかたにしなければならない(MUST)。
- **FR-005**: システムは、CI から、拡張機能の E2E と `.vsix` の配布をなくさなければならない(MUST)。品質ゲートの検査は弱めない。
- **FR-006**: システムは、「担当者の名寄せを見る」一覧(`GET /api/assignees`、docs/画面構成.md)を、Web の画面に持たなければならない(MUST)。
  拡張機能のコマンドにしかなく、拡張機能をやめると、自動でまとめた組を確かめる手段がなくなるため(`match-assignees/match-by-similar-name`)。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: リポジトリに、`vscode` の API を import するコードと、`@types/vscode`、`@vscode/vsce`、`vscode-extension-tester` の依存がない。
- **SC-002**: 製品の記述のすべてのシナリオの id に、Web の E2E がある。
- **SC-003**: 品質ゲートが、拡張機能なしで通る。

## Assumptions

- 製品の記述は変えない。拡張機能のことは、すでに製品の記述にない(docs/製品の画面.md は Web の画面だけを書いている)。plan で確かめる。
- 消すのは拡張機能に属するものだけで、Web アプリの振る舞いは変えない。
