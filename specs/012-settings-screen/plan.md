# Implementation Plan: ダッシュボードでの設定の編集(settings-screen)

**Branch**: `feature/settings-screen` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/012-settings-screen/spec.md`

## Summary

011 が用意する SQLite の設定の保存先と画面の枠の上に、設定の画面と、`GET /api/settings`、`PUT /api/settings`、`GET /api/env-presence` を載せる。
設定の検査は、サーバーの純粋な関数1つに置き、`PUT` の入口で必ず通す。画面は検査をしない。サーバーの 422 の理由を、項目の横に出すだけにする。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は差分だけを書く。

- 検査は、既存の `src/config/settings-draft.ts` の `validateDraft` と、`src/config/settings.ts` の URL と `csv` の検査の部品を使い、新しい検査は作らない(FR-006、FR-007、FR-016)。
  サーバーの入口は、011(PR #79)が作った `src/config/settings-api.ts`(`checkSettings`、`usableSettings`)。
  受け取った JSON を `draftFromSettings` で下書きに直し、
  既存の検査の結果を、場所と `IssueKind` で返す。この機能は、これを置き換えない
- 保存は `src/db/` の書く関数1つが、`revision` の比較と3つの設定の書き込みを1つのトランザクションで行う(FR-005、FR-011)。MCP からは import できない(FR-013)
- 環境変数の有無は `src/config/env-presence.ts` の関数が、保存済みの設定にある名前だけで決める(FR-008、FR-009)
- 画面は `src/web/settings/` に置く。3つの表をタブで切り替え、下書きはブラウザの中にだけ持つ(FR-001、FR-012、FR-015)
- 調べたこと: [research.md](research.md)、型と検査: [data-model.md](data-model.md)、
  HTTP API: [contracts/settings-api.md](contracts/settings-api.md)、確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 実行時の追加依存なし。Hono、Preact、`better-sqlite3` は 011 が入れたものを使う

**Storage**: SQLite の `projects`、`project_sources`、`credentials`、`members`、`member_accounts`、`settings_meta`([docs/データ構造.md](../../docs/データ構造.md#テーブル))。
テーブルとマイグレーションは 011 の土台に合わせる。この機能で新しいテーブルは足さない。
同じ DB には、課題の控え(`source_cache`、`tasks` など)も入る(設計 PR #71)。設定の保存は、控えとは別のトランザクションで、控えのテーブルには触れない

**Testing**: Vitest(検査、保存、環境変数の有無)、fast-check(検査)、jsdom(画面の部品)、Playwright(E2E)。
StrykerJS は `src/core/` と `src/adapters/` が対象なので、この機能の範囲外

**Target Platform**: 011 のコンテナ(Linux、非 root)

**Project Type**: Web アプリ(1コンテナ、1プロセス)

**Performance Goals**: 時間の目標は置かない。個人用で、設定の保存はまれなため。上限(各表1,000行、1行の取得元と表記は1,000個、文字列は4,096文字)は、受け取る大きさを抑えるための決まりで、上限いっぱいでも保存できることだけを確かめる

**Constraints**: トークンの値を扱わない。保存と画面を開くことで外部へ取りに行かない。製品のコードにテスト用の分岐を入れない

**Scale/Scope**: 要件 FR-001〜FR-018、シナリオ6つ(`edit-settings/*`)。011 の決まりは変えない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 値の入口も出口もない。環境変数は名前と「ある」「ない」だけ(FR-008)。画面の文字は `textContent` |
| II 読み取り専用 | 合格 | 外部サービスへ取りに行かない。変えるのはアプリ自身の設定だけ |
| III 更新を押したときだけ | 合格 | 保存、画面を開く、環境変数の有無の確認は、どれも外部へ出ない(FR-010、SC-005) |
| IV テスト | 合格 | 検査はユニットとプロパティ。6シナリオに E2E を1つずつ、名前は id にそろえる。テスト用の分岐なし |
| V 品質ゲート | 合格 | 既存の検査をそのまま通す。`src/web/` のユニットは jsdom |
| VI シンプルさ | 合格 | 依存0。DB は設定だけ。設定を変える入口は `PUT /api/settings` の1つで、MCP は変えられない(FR-013)。認証は 011 の場所のまま |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-26): 合格。[data-model.md](data-model.md) に、トークンの値を持つ項目はない。
[contracts/settings-api.md](contracts/settings-api.md) の入口は、docs の3つだけ。違反はないので Complexity Tracking は空。

残るリスク: 画面を開ける人は `urlPrefix` を書き換えて、トークンの送り先を変えられる。認証なしで `127.0.0.1` だけの間は、
[docs/セキュリティ.md](../../docs/セキュリティ.md#残るリスク) が許容している。この機能は、その状態を変えない。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

製品の記述(`docs/機能-設定の編集.md`)は、この機能では変えない。次の5行は、`docs/` の作り方の側で、決まりが足りないか重なっているところ。
設計 PR は、main から切った `design/<中身>` のブランチで、この機能の PR と分けて出す。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/画面構成.md | 「HTTP API」の `GET /api/env-presence` と `GET /api/settings` | 同じ「ある」「ない」が2か所にある。`GET /api/env-presence` を、名前を受け取らず、保存済みの設定から名前を決めて返す入口と書く。`GET /api/settings` からは「環境変数の「ある」「ない」を添える」を外す。名前を受け取る形では、「画面から届いた名前は調べない」と食い違う | #74 | merged |
| docs/画面構成.md | 「HTTP API」 | 422(間違い)と409(版の違い)の応答の形が書かれていない。422 は「項目の場所と理由の種類」の一覧、409 は「今の版」を返すと書く([contracts/settings-api.md](contracts/settings-api.md)) | #74 | merged |
| docs/データ構造.md | 「テーブル」と「credentials」 | `credentials` の `service` が空のときの保存の形(`NULL`)と、空文字列を `NULL` に直す決まりが書かれていない | #74 | merged |
| docs/画面構成.md | 「設定の画面」の「外で設定が変わったとき」 | 保存していない変更がないときに、外での変更を気づく仕組みが書かれていない(書かれているのは保存時の 409 だけ)。ページが見える状態に戻ったときに `GET /api/settings` を呼び、`revision` が違えば読み直す、と書く | #74 | merged |
| docs/画面構成.md | 「HTTP API」の設定の経路の応答 | 422 の `path` を「JSON ポインター」と書いたが、既存の検査(`validateDraft`)の `path` は `projects[1].sources[0]` の形で、`code` は既存の `IssueKind`(`key-duplicate` など)。docs 全体構成の「検査の論理は使い回す」に従い、`path` の形と `code` の名前を既存に合わせて書き直す | #76 | merged |
| docs/セキュリティ.md | ネットワークの守り(断り方) | 403 と 415 の本文を空にする(011 の実装で出た。この機能の `GET /api/env-presence` も同じ断り方に従う) | #80 | merged |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/012-settings-screen/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── settings-api.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

```text
src/
├── core/
│   ├── messages.ts            # Settings、EnvPresence の型(サーバーと画面で共有)
│   └── settings-messages.ts   # 既存。SettingsDraft、SettingsIssue、上限の定数を再利用する
├── config/
│   ├── settings-draft.ts      # 既存。validateDraft などを再利用する
│   ├── settings-api.ts        # 011 で済み。API の形と既存の検査をつなぐ。上限の code だけ直す(T005a)
│   └── env-presence.ts        # 新規。名前の集まりから「ある」「ない」を作る(純粋。環境変数の map を受け取る)
├── db/
│   ├── settings-read.ts       # 011 で済み
│   └── settings-write.ts      # 011 で済み
├── server/
│   ├── app.ts                 # 011 で済み。/api/env-presence を結ぶ
│   └── routes/
│       ├── settings.ts        # 011 で済み。GET/PUT /api/settings
│       └── env-presence.ts    # 新規。GET /api/env-presence
└── web/
    └── settings/
        ├── SettingsPage.tsx   # タブ、保存、読み直しの選び
        ├── dirty.ts           # 保存していない変更の判定(下書きの型と変換は、既存の settings-draft.ts を使う)
        ├── ProjectsTable.tsx
        ├── CredentialsTable.tsx
        └── MembersTable.tsx

test/
├── unit/、property/           # env-presence、routes-env-presence、画面の部品(jsdom)
└── e2e-web/edit-settings/     # 6シナリオ(Playwright)。ファイル名とテスト名は id にそろえる
```

**Structure Decision**: 011 の構成のまま。新しい純粋な部品は検査と環境変数の有無の2つで、どちらも HTTP も DB も知らない。
書く関数と読む関数は export を分け、`mcp` が書く側を import できないようにする([docs/全体構成.md](../../docs/全体構成.md#モジュール))。

## Complexity Tracking
