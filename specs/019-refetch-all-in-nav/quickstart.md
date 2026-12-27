# Quickstart: 全部の案件をナビゲーションから取り直す

## 前提

- リポジトリをクローンしたディレクトリで、Node.js と pnpm を使えること。
- 依存関係がインストール済みであること。
- E2E は偽の Backlog、GitHub、GitLab サービスを使うため、実サービスのトークンを使わない。

## ユニット検査

```bash
pnpm exec vitest run test/unit/server/board.test.ts test/unit/web/app.test.tsx test/unit/web/board/board-page.test.tsx
```

次を確認する。

- ナビゲーション応答の取り直し対象数が、重複を除いてサービス別と CSV 別に分かれる。
- 課題の画面の上の帯に全件取り直しボタンがない。
- ダイアログが `role="dialog"` を持ち、開閉時のフォーカスと Escape を扱う。
- 「やめる」では `BoardApi.refetch` を呼ばない。
- 「取り直す」では `BoardApi.refetch` を1回だけ呼ぶ。

## E2E 検査

```bash
pnpm exec playwright test test/e2e-web/refetch-all-tasks
```

既存の `refetch-all-tasks/*` シナリオを、ナビゲーションの共通操作から開始する流れに更新する。
確認用のシナリオでは、API のサービス別件数、Backlog CSV の説明、キャンセル時の外部要求0件を確認する。

## 品質ゲート

```bash
pnpm run format:check
pnpm run lint
pnpm run check:read-only
pnpm run typecheck
pnpm run test:coverage
pnpm run build
pnpm run build:web
pnpm run build:server
pnpm run lint:md
```

E2E、SCA、SAST、gitleaks、ミューテーション検査は [docs/品質.md](../../docs/品質.md) の既存手順で実行する。
