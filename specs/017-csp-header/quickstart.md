# Quickstart: Web の CSP ヘッダー

## 前提

- Node.js と pnpm が `.tool-versions` の設定で使えること
- 依存がインストール済みであること

## ユニットテスト

```bash
pnpm exec vitest run test/unit/server/routes-health-static.test.ts test/unit/web/board/gantt-view.test.tsx
```

HTML 応答のヘッダー値と、ガントの位置と幅の既存の期待値を確認する。

## Web E2E

```bash
pnpm run build:web
pnpm run build:server
pnpm exec playwright test test/e2e-web/csp-header
```

課題のガント、一覧、バーンダウンと設定画面を操作し、CSP 違反が0件であることを確認する。

## 全ゲート

```bash
pnpm run format:check
pnpm run lint
pnpm run check:read-only
pnpm run typecheck
pnpm run test:coverage
pnpm run build
pnpm run test:e2e:web
pnpm run lint:md
```
