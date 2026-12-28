# Implementation Plan: 課題の画面から担当者を名寄せする(name-matching)

**Branch**: `feature/name-matching` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/025-name-matching/spec.md`

## Summary

ガントチャートまたは一覧で表示している担当者名を選び、選んだ表示名を構成する元の表記を同じタブの一時データで設定の画面へ渡す。
設定の「担当者の対応表」タブは、表記を入れた名前空欄の新しい行を下書きへ足し、既存の保存ボタンと `PUT /api/settings` で保存する。
課題の画面での保存、外部サービスへの要求、MCP、SQLite の保存形式は追加しない。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: Preact、Vite、Hono、better-sqlite3、Vitest、fast-check、Playwright。新しい依存は足さない

**Storage**: 永続化は既存の `members` と `member_accounts` のまま。画面をまたぐ一時データは同じタブの `sessionStorage` に置き、設定の下書きへ反映した直後に消す

**Testing**: Vitest の assignee、view-state、ガント、一覧、設定画面のユニットテスト、fast-check の表記集合テスト、Playwright Web E2E。既存の品質ゲートを弱めない

**Target Platform**: Node.js 26 の単一コンテナ Web アプリ。ホスト公開は既存どおり `127.0.0.1` のみ

**Project Type**: Preact + Vite の画面と Hono サーバーを持つ Web アプリ

**Performance Goals**: 名寄せの開始、名前の選択、設定への移動は管理ツールへの要求なしで完了する。設定保存時の自アプリ API 呼び出しは既存の `PUT /api/settings` 1回だけにする

**Constraints**: 表記は URL、履歴、ログ、外部サービスの要求に入れない。
受け渡しデータは文字列配列として検査し、未知の形や上限超過を破棄する。
既存の名寄せ、設定の競合、離脱確認、アクセシビリティの契約を維持する。
Issue #86 のマイルストーンは含めない

**Scale/Scope**: 個人用アプリの現在の画面に表示される担当者。1回の受け渡しは既存設定の文字列上限と表記数上限に従う。永続エンティティ、HTTP API、DB マイグレーションは追加しない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 表記はトークンではなく、URL、ログ、エラー本文へ出さない。画面では文字として扱う |
| II 読み取り専用 | 合格 | 課題の画面と名寄せ受け渡しでは外部サービスへ書かず、既存の取得経路も呼ばない |
| III API は更新ボタンを押したときだけ叩く | 合格 | 課題の画面では API を呼ばず、設定保存を押したときだけ既存の `PUT /api/settings` を呼ぶ |
| IV ビジネスロジックのユニットテストと E2E テスト | 合格 | 表記集合、表示、設定下書きのユニットとプロパティ、3つの製品シナリオの E2E を追加する |
| V 品質ゲート | 合格 | 既存の format、lint、typecheck、coverage、build、E2E、markdownlint などを維持する |
| VI シンプルさ、設定を変えられるのは Web 画面だけ | 合格 | 保存形式と API を増やさず、既存の設定画面の保存だけを使う。MCP は変更しない |
| 製品の記述を先に直す | 承認待ち | `design/name-matching` で4文書を変更し、設計 PR `FEATURE_PR` の承認・マージ後に実装する |

## Design Feedback

*GATE: すべての行に設計 PR ができ、マージされるまで機能 PR をマージしない。*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/製品の画面.md | 課題の画面、設定の画面 | ガント・一覧から名寄せを始め、選んだ表記を設定の新しい行へ渡す流れを追加 | FEATURE_PR | 承認待ち |
| docs/機能-担当者の名寄せ.md | シナリオ | 課題の画面で選び、既存の名寄せ結果の全表記を対応表へ渡すシナリオを追加 | FEATURE_PR | 承認待ち |
| docs/機能-設定の編集.md | シナリオ | 受け取った表記を名前付きで既存の設定保存へ渡すシナリオを追加 | FEATURE_PR | 承認待ち |
| docs/画面構成.md | 課題の画面、設定の画面 | 名寄せ中の操作、同一タブの一時データ、下書き反映と既存保存境界を追加 | FEATURE_PR | 承認待ち |
| .specify/memory/constitution.md | なし | 原則の変更なし | なし | - |

## Project Structure

### Documentation (this feature)

```text
specs/025-name-matching/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── name-matching-ui.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── assignee.ts                 # 表示名と元の表記の選択肢を作る
│   ├── messages.ts                 # TaskView の担当者選択肢を運ぶ共有型
│   └── name-matching.ts            # 一時データの検査と選択表記の重複除去
├── web/
│   ├── App.tsx                     # 設定画面への通常遷移を維持
│   ├── board/
│   │   ├── BoardPage.tsx           # 名寄せモードと選択状態を管理
│   │   ├── GanttView.tsx            # ガントの担当者選択ボタン
│   │   └── TaskList.tsx             # 一覧の担当者選択ボタン
│   └── settings/
│       ├── MembersTable.tsx         # 受け渡し表記入りの新しい行を表示
│       ├── SettingsPage.tsx          # 一時データの消費と members タブ選択
│       └── name-matching.ts          # sessionStorage の読み書き
└── styles.css                       # 名寄せモードと選択状態

test/
├── unit/core/assignee.test.ts
├── unit/core/name-matching.test.ts
├── unit/core/view-state.test.ts
├── unit/web/board/board-page.test.tsx
├── unit/web/board/gantt-view.test.tsx
├── unit/web/board/task-list.test.tsx
├── unit/web/settings/settings-page.test.tsx
├── unit/web/settings/members-table.test.tsx
├── property/name-matching.property.test.ts
└── e2e-web/view-project-tasks/
    ├── start-name-matching.spec.ts
    └── save-picked-assignee-spellings.spec.ts
```

**Structure Decision**: 既存の `AssigneeIndex` と `TaskView` の名寄せ結果を拡張し、課題の表示単位で表示名と元の表記を運ぶ。
画面の選択状態は `BoardPage` に置き、保存ボタンは汎用の一時データへ変換する。
設定の読み込み後に一時データを `SettingsDraft.members` へ反映し、既存の検査・保存・競合処理を再利用する。

## Phase 0: Research Summary

[research.md](research.md) にまとめた。

- R1: URL ではなく同じタブの `sessionStorage` を使う。
- R2: 表示名と構成する全表記を選択肢として画面へ渡す。
- R3: 設定読み込み後に新しい下書き行へ反映し、1回で消費する。
- R4: 既存行への追加は後続に分ける。
- R5: ボタンと `aria-pressed` でキーボード・読み上げを維持する。
- R6: マイルストーンは後続にし、種類を識別できる境界だけ再利用する。
- R7: API、DB、MCP は変更しない。

## Phase 1: Design

### Data and view contract

1. `TaskView` が担当者の表示名と元の表記集合を運べるようにする。既存の `assigneeNames`、検索、集計、MCP の読み取り応答の意味は変えない。
2. `AssigneeIndex` の対応表の人、自動の組、決まらない表記から、表示名ごとの選択肢を作る。対応表の人は全 `accounts`、自動の組は全 `spellings` を使う。
3. 選択済み表記を種類と配列で表す純粋な変換・検査を `src/core/name-matching.ts` に置く。JSON の形、空文字、重複、既存の上限を検査する。

### Board interaction

1. `BoardPage` が名寄せモード、選択中の表示名、選択済み表記を保持する。通常表示では現在の名前を文字として出し、名寄せ中だけボタンにする。
2. `GanttView` と `TaskList` は同じ担当者選択肢を受け取り、課題の文脈が分かる accessible name と `aria-pressed` を付ける。
3. 「名寄せを保存」は選択済み表記を検査して `sessionStorage` へ置き、`/settings` へ遷移する。設定保存は実行しない。失敗時は現在の画面に通知する。
4. 「名寄せをやめる」は選択と一時データを破棄する。ページを開き直すと通常表示へ戻る。

### Settings interaction

1. `SettingsPage` は設定を読み込んだ後、`sessionStorage` の受け渡しデータを1回だけ検査する。
2. `kind=assignee` だけを `members` の末尾へ `{ name: "", accounts: spellings }` として追加し、members タブへ移る。未知の形は無視して現在の設定を表示する。
3. 反映後の dirty、離脱確認、外部変更、409、422、既存 `PUT /api/settings` は変更しない。新しい行を保存するまで永続化しない。
4. 表記と名前は既存の文字表示規則に従い、HTML として解釈しない。

### Constitution re-check

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I〜II | 合格 | 表記を URL とログへ出さず、外部サービスへ書かない |
| III〜IV | 合格 | 設定保存ボタン以外で API を呼ばず、純粋な表記集合テストと製品シナリオ E2E を追加する |
| V | 合格 | 既存品質ゲートを実行し、読み取り専用検査を弱めない |
| VI | 合格 | 永続形式、API、MCP を増やさず、既存設定保存へ接続する |
| 製品の記述を先に直す | 承認待ち | `FEATURE_PR` の設計 PR が承認・マージされるまで実装しない |

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| なし | constitution の原則に反する複雑さは追加しない | - |
