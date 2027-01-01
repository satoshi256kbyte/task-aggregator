# Quickstart: 課題の画面から担当者を名寄せする

## 前提

- 設計 PR `FEATURE_PR` が承認・マージされ、設計文書が feature ブランチへ反映されていること
- テスト用の案件と、担当者の表記が異なる複数サービスの控えがあること
- Node.js と pnpm はリポジトリの `.tool-versions` と `package.json` に従うこと

## ユニットテスト

```bash
corepack pnpm exec vitest run \
  test/unit/core/assignee.test.ts \
  test/unit/core/view-state.test.ts \
  test/unit/web/board/gantt-view.test.tsx \
  test/unit/web/board/task-list.test.tsx \
  test/unit/web/settings/members-table.test.tsx \
  test/unit/web/settings/settings-page.test.tsx
```

確認すること:

- 表示名から対応表の全表記または自動の組の全表記を選べる。
- ガントと一覧で同じ表記集合を選べる。
- 選択、解除、保存、取り消しをキーボードで操作できる。
- 不正な `sessionStorage` 値が設定の下書きを壊さない。
- 設定を保存したときだけ既存の保存 API が呼ばれる。

## E2E テスト

```bash
corepack pnpm run test:e2e -- \
  test/e2e-web/view-project-tasks/start-name-matching.spec.ts \
  test/e2e-web/view-project-tasks/save-picked-assignee-spellings.spec.ts
```

確認するシナリオ:

- `match-assignees/start-from-board`
- `match-assignees/select-names-accessibly`
- `edit-settings/save-picked-assignee-spellings`

期待する結果:

1. ガントまたは一覧で「名寄せ」を始める。
2. 画面の担当者名を選ぶと選択状態と件数が変わる。
3. 「名寄せを保存」を押しても課題の控えや外部サービスへの要求は変わらない。
4. 設定の「担当者の対応表」に表記入りの新しい行が出る。
5. 名前を入力して保存すると既存の `PUT /api/settings` が1回だけ呼ばれる。
6. 名前と表記が次に開く課題の画面の名寄せ結果へ反映される。

## 品質確認

```bash
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm run test:coverage
corepack pnpm run build
corepack pnpm exec markdownlint-cli2 \
  specs/025-name-matching/*.md \
  specs/025-name-matching/contracts/*.md \
  specs/025-name-matching/checklists/*.md
```

設計文書の変更は設計 worktree で確認し、feature worktree の品質確認では設計 PR の承認状態を先に確認する。
