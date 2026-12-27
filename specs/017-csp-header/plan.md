# Implementation Plan: Web の CSP ヘッダー(csp-header)

**Branch**: `feature/csp-header` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

## Summary

Web の HTML 応答だけに CSP ヘッダーを付け、ガントの動的な位置指定からインラインの `style` 属性をなくす。
Vite のビルド成果物は確認済みで、index.html の設定変更は不要である。

## Technical Context

**Language/Version**: TypeScript 6.0.3、Node.js 26  
**Primary Dependencies**: Hono 5.0.6、Preact 11.3.0、Vite 8.4.6、Playwright 1.66.1  
**Storage**: 変更なし  
**Testing**: Vitest、Playwright。ユニットでヘッダー値と動的属性を確認し、E2E で4画面経路の CSP 違反を確認する  
**Target Platform**: Node.js 26 の単一コンテナ Web サーバー  
**Project Type**: Web アプリ  
**Performance Goals**: 既存の HTML 応答へ定数ヘッダーを追加するだけで、測定目標は置かない  
**Constraints**: docs のインライン禁止を維持する。API、MCP、healthz、アセットの既存挙動を変えない。製品の記述は変更しない  
**Scale/Scope**: HTML 応答の共通ミドルウェア、ガントの動的な3種類の位置、ユニットとWeb E2E

## Constitution Check

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | CSP を追加してもトークンをログや本文へ出さない。動的値は既存の数値だけ |
| II 読み取り専用 | 合格 | 外部サービスの呼び出しと更新経路を変更しない |
| III API は更新ボタンだけ | 合格 | HTML ヘッダーと描画属性だけの変更 |
| IV テスト | 合格 | ヘッダーのユニットテストと4画面経路のE2Eを追加する |
| V 品質ゲート | 合格 | 既存の品質ゲートを弱めず、変更した Markdown も lint する |
| VI シンプルさ | 合格 | 新しい依存、保存先、サービスを追加しない |
| セキュリティ設計 | 合格 | docs の CSP の値をそのまま実装し、`style-src-attr 'none'` で inline style を拒否する |

## Design Feedback

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| docs/セキュリティ.md | 画面(ブラウザ)の CSP | 変更なし。既存の「インラインは許可しない」を実装で満たす | - | - |
| docs/(製品の記述) | - | 変更なし | - | - |
| constitution | - | 変更なし | - | - |

## Architecture and Data Flow

1. Hono の共通ミドルウェアがルート処理を実行する。
2. 応答の Content-Type が `text/html` の場合だけ、定数 CSP をヘッダーに追加する。
3. Vite の HTML は同一オリジンの外部 script/style を読み込む。
4. ガントの位置と幅は `data-*` 属性で DOM へ渡し、外部 CSS が typed `attr()` からパーセント値を作る。
5. Playwright は各表示経路のブラウザーイベントを確認する。

## Project Structure

```text
src/server/app.ts                         # HTML 応答への CSP
src/web/board/GanttView.tsx               # style 属性を data 属性へ置換
src/web/styles.css                        # data 属性を読む外部 CSS

test/unit/server/routes-health-static.test.ts  # ヘッダー値
 test/unit/web/board/gantt-view.test.tsx       # 動的属性
 test/e2e-web/csp-header/*.spec.ts              # CSP 違反なし

specs/017-csp-header/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── csp-header.md
└── tasks.md
```

## Complexity Tracking

なし。新しい依存や抽象化は追加しない。

## Post-Design Constitution Check

合格。docs の決まりと実装の差はなく、設計 PR は不要である。
