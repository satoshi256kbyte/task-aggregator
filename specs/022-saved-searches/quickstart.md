# Quickstart: 保存した検索条件

## 前提

- 設計 PR の文書変更が承認・マージされ、feature ブランチがその変更を取り込んでいること
- 作り物の案件と課題を使える空の SQLite
- GitHub、GitLab、Backlog の偽サーバーを使う E2E の既存セットアップ

## 確認するシナリオ

### 保存と再表示

1. 案件全体の課題を開く。
2. 担当者、マイルストーン、タグからキーワードを複数選ぶ。
3. 保存操作を選び、名前を入力して保存する。
4. 左の案件の下に「保存した検索」と名前が出ることを確認する。
5. ページを開き直し、名前が残ることを確認する。

期待する結果: 保存した名前とキーワードがサーバーに残り、管理ツールへの要求は増えない。

### 保存条件を開く

1. 左のナビゲーションで保存した名前を選ぶ。
2. 案件全体の課題が開き、保存したキーワードの札が出ることを確認する。
3. URL の `project` と `savedSearch` を使ってページを開き直す。
4. 同じキーワードと絞り込みが復元されることを確認する。
5. 画面でキーワードを足すか外し、保存した名前の条件自体は変わらないことを確認する。

期待する結果: 保存した条件は現在の画面の編集と分離され、ガント、一覧、バーンダウンチャートで同じキーワードが効く。

### 削除と元に戻す

1. 保存した名前の横の × を選ぶ。
2. 確認なしで名前が消え、元に戻す操作を含む通知が出ることを確認する。
3. 元に戻す操作を選ぶ。
4. 同じ名前とキーワードがナビゲーションに戻ることを確認する。
5. 偽サーバーへの要求記録に、保存・削除・元に戻す以外の外部要求がないことを確認する。

## 実行する検査

実装後は開発者向けガイドと品質の確かめ方に従い、少なくとも次を実行する。

```bash
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run check:read-only
corepack pnpm run typecheck
corepack pnpm run test:coverage
corepack pnpm run build
TMT_E2E_PORT_BASE=28080 corepack pnpm run test:e2e
corepack pnpm exec markdownlint-cli2 specs/022-saved-searches docs/製品の画面.md docs/機能-課題の絞り込み.md docs/製品のデータ.md docs/画面構成.md docs/データ構造.md
```

E2E は、次のシナリオ id とテスト名を一致させる。

- `saved-searches/save-current-keywords`
- `saved-searches/open-saved-search`
- `saved-searches/delete-and-undo-saved-search`

仕様の実装は、設計文書の承認とマージ後に開始する。
