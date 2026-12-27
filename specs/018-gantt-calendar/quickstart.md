# Quickstart: ガントチャートの日付見出しと休みの日

## 前提

- Node.js 26 と pnpm は `.tool-versions` と `package.json` の指定を使う。
- 依存は作業ツリーですでに入っている。新しい依存を足す実装時は `pnpm install` で lockfile を更新する。
- 画面の変更を含むため、実装 PR では既存の画面と変更後のスクリーンショットを明るいテーマと暗いテーマで撮る。

## 実装前の設計ゲート

1. 設計ブランチ `design/gantt-calendar` の docs 変更を人が確認する。
2. 設計 PR がマージされたら、`feature/gantt-calendar` を `origin/main` に追いつかせる。
3. この Spec の Design Feedback と `/speckit.analyze` を再確認する。
4. 人の承認前に製品の記述と実装を変更しない。

## ローカル確認

```bash
export PATH=/Users/satoshi/.local/share/mise/installs/pnpm/12.16.1:$PATH
pnpm run format:check
pnpm run lint
pnpm run check:read-only
pnpm run typecheck
pnpm run test:coverage
pnpm run build
```

画面の E2E とスクリーンショットは、他の作業ツリーと固定ポートを共有する。
実装 PR ではリポジトリの手順に従って `.e2e-lock` を取得し、終了時に必ず解放する。

```bash
rm -rf test-results
until mkdir /Users/satoshi/Documents/1_repositories/task-multi-tracker/.worktrees/.e2e-lock 2>/dev/null; do sleep 20; done
trap 'rmdir /Users/satoshi/Documents/1_repositories/task-multi-tracker/.worktrees/.e2e-lock' EXIT
pnpm run test:e2e
```

## 実装後の確認点

- 月またぎの見出しと棒の列が同じ日を指す。
- 土日、収録済みの祝日、平日の見出しと本体の分類が一致する。
- 今日の見出しの印と既存の今日の縦線が同じ列にある。
- 祝日の外部通信がなく、同梱表にない年でも土日が判定される。
- `switch-task-view/read-gantt-calendar` の E2E が製品の記述に対応する。
- Issue #109 のイナズマ線の営業日計算をこの実装へ混ぜない。
