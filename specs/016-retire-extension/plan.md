# Implementation Plan: VS Code 拡張機能をやめる(retire-extension)

**Branch**: `feature/retire-extension` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/016-retire-extension/spec.md`

## Summary

拡張機能のコード、ビルド、配布、E2E を消し、使う人と開発する人の説明を Web アプリにそろえる。何を消すかは
[docs/技術スタック.md](../../docs/技術スタック.md) の「廃止するもの」が決めているので、この計画は差分だけを書く。

- 消すものの一覧は research R1。消したあと、型の検査と、使われない export の確かめで取り残しを見つける
- スクリプトの名前を docs/品質.md の表にそろえる(`test:e2e` は Playwright、`build` はサーバーと画面)(research R2)
- 名寄せの3つのシナリオを Web の E2E に移してから、拡張機能の E2E を消す(research R3)
- README と CONTRIBUTING を、Web アプリとコンテナの使い方と開発のしかたにする(research R4)
- 調べたこと: [research.md](research.md)

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26([docs/技術スタック.md](../../docs/技術スタック.md))

**Primary Dependencies**: 足さない。`@types/vscode`、`@vscode/vsce`、`vscode-extension-tester` を外す

**Storage**: 変更なし

**Testing**: Vitest、Playwright。名寄せの3シナリオを Playwright に移す

**Target Platform**: 011 のコンテナ

**Project Type**: Web アプリ(1コンテナ、1プロセス)

**Constraints**: Web アプリと MCP の振る舞いを変えない。品質ゲートの検査を弱めない(消すのは拡張機能に属する検査だけ)

**Scale/Scope**: 要件 FR-001〜FR-005、3シナリオ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 通信の経路は変えない |
| II 読み取り専用 | 合格 | 読み取り専用の検査(`check:read-only`)は残す |
| III 更新を押したときだけ | 合格 | 振る舞いを変えない |
| IV テスト | 合格 | 拡張機能の E2E にしかないシナリオを、消す前に Web の E2E に移す |
| V 品質ゲート | 合格 | 拡張機能の E2E のジョブだけを外し、Web の E2E は `e2e` のジョブで動かす(docs/品質.md の表のとおり) |
| VI シンプルさ | 合格 | 使わないコードと依存を消す |
| 技術スタックの制約 | 合格 | docs/技術スタック.md の「廃止するもの」のとおり |

設計後の再判定(2026-12-27): 合格。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/(作り方) | None | None。docs/品質.md と docs/技術スタック.md は、すでに拡張機能をやめたあとの形を書いている | - | - |
| docs/(製品の記述) | None | None。製品の記述は Web の画面だけを書いている | - | - |
| constitution | None | None | - | - |

## Project Structure

### Documentation (this feature)

```text
specs/016-retire-extension/
├── plan.md
├── research.md
└── tasks.md             # /speckit.tasks が作る
```

データの形と HTTP の形は変えないので、data-model.md と contracts/ は作らない。

### Source Code (repository root)

```text
src/
├── extension/、webview/、storage/   # 消す
├── core/quick-pick-text.ts          # 消す
└── config/settings.ts               # settings.json を読む部分を消す

test/
├── e2e/                             # 消す(ExTester)
├── e2e-web/match-assignees/         # 足す(名寄せの3シナリオ)
└── unit/                            # 拡張機能のユニットテストを消す

.github/workflows/
├── ci.yml                           # 拡張機能の E2E のジョブを外す
└── release.yml                      # 消す

package.json、README.md、CONTRIBUTING.md、vitest.config.ts、stryker.config.json、eslint の設定
```

**Structure Decision**: 消すのは拡張機能に属するものだけ。Web アプリと MCP が使う `core`、`adapters`、`config`、`db`、`server` の部品は残す。

## Complexity Tracking

なし。
