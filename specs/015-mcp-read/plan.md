# Implementation Plan: MCP で案件と課題を読む(mcp-read)

**Branch**: `feature/mcp-read` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/015-mcp-read/spec.md`

## Summary

`/mcp` に、読み取りだけの MCP のサーバーを置く。作り方は [docs/MCP.md](../../docs/MCP.md) が決めているので、この計画は差分だけを書く。

- SDK は `@modelcontextprotocol/sdk` 1.32.3 と `zod` 4.6.7。`WebStandardStreamableHTTPServerTransport` を、セッションなし、
  JSON の応答で使い、Hono の `/mcp` に載せる(research R1)
- `src/mcp/` は、読む関数の口(`McpReader`)を受け取る。口は `src/server/app.ts` が、画面と同じ `buildNav` と `buildBoard` で作る。
  `src/mcp/` の import は `src/core/` と SDK と `zod` だけにし、ESLint で止める(research R2)
- `list_tasks` は、画面と同じ並びで、`limit` と `cursor` でページを送る。担当者、マイルストーン、タグの絞り込みは、
  画面の検索ボックスと同じ `src/core/search.ts` を使う(research R3、R5、設計 PR #98)
- 出力は `structuredContent` と、同じ JSON の文字列。タスクの担当は `assigneeNames`(設計 PR #99)。URL のクエリは外す(research R4)
- 調べたこと: [research.md](research.md)、型: [data-model.md](data-model.md)、ツールの形: [contracts/mcp-tools.md](contracts/mcp-tools.md)、
  確かめ方: [quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: `@modelcontextprotocol/sdk` 1.32.3、`zod` 4.6.7(docs/技術スタック.md のバージョンと同じ)

**Storage**: 変更なし。控えと設定を読むだけ

**Testing**: Vitest(ツールの入出力、`cursor`)、fast-check(ページ送りのプロパティ)、Playwright と SDK のクライアント(3シナリオ)。
StrykerJS は既存の範囲のまま

**Target Platform**: 011 のコンテナ

**Project Type**: Web アプリ(1コンテナ、1プロセス)

**Performance Goals**: 時間の目標は置かない(012〜014 と同じ)

**Constraints**: MCP から外へ通信しない。設定と控えを書かない。出力にトークン、URL のクエリ、CSV の場所を入れない。
拡張機能のビルドとテストは壊さない

**Scale/Scope**: 要件 FR-001〜FR-009、3シナリオ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | MCP の出力にトークンの値を入れない。読むのは画面と同じ応答の作り方 |
| II 読み取り専用 | 合格 | 外部サービスへの通信を持たない。`src/mcp/` は `adapters` を import できない |
| III 更新を押したときだけ | 合格 | MCP は更新を起こさない。控えを読むだけ |
| IV テスト | 合格 | 3シナリオに E2E を1つずつ。ページ送りのプロパティテスト |
| V 品質ゲート | 合格 | 既存の検査をそのまま通す。`src/mcp/` の網羅率の目標は docs/品質.md のとおり |
| VI シンプルさ、設定は Web だけ | 合格 | 4つのツールだけ。設定を変えるツールを置かない |
| 技術スタックの制約 | 合格 | 公式の SDK、Streamable HTTP だけ(stdio は使わない) |

設計後の再判定(2026-12-27): 合格。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/機能-MCPで読む.md、docs/MCP.md | ねらい、シナリオ、ツール | `list_tasks` を担当者、マイルストーン、タグで絞る(clarify Q1) | #98 | merged |
| docs/MCP.md、docs/画面構成.md | ツール、`GET /api/state` | 担当を全員の名前 `assigneeNames` にそろえる | #99 | open |
| docs/(作り方) | None | None。`src/mcp/` が `db` を直接読まないのは、docs の「使えるのは `db` の読む関数、`core`、`config` だけ」の中に収まる | - | - |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/015-mcp-read/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── mcp-tools.md
└── tasks.md             # /speckit.tasks が作る
```

### Source Code (repository root)

```text
src/
├── mcp/
│   ├── reader.ts          # McpReader(読む関数の口)
│   ├── server.ts          # McpServer に4つのツールを載せる
│   ├── tools.ts           # ツールの入力の検査と、出力の形
│   ├── tasks.ts           # 絞り込みと、MCP のタスクの形
│   ├── cursor.ts          # cursor を作る、読む
│   └── http.ts            # Hono の /mcp に、トランスポートを載せる
└── server/
    └── app.ts             # /mcp を、Host/Origin ガードと認証スロットのあとに置き、McpReader を渡す

eslint.config.js           # src/mcp/ の no-restricted-imports

test/
├── unit/mcp/
├── property/              # ページ送り
└── e2e-web/read-with-mcp/
```

**Structure Decision**: MCP の部品は `src/mcp/` に置き、トランスポートを `http.ts` に分ける(docs/MCP.md「入口を足すだけで、別のトランスポートを追加できる」)。

## Complexity Tracking

なし。
