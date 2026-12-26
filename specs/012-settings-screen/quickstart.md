# Quickstart: ダッシュボードでの設定の編集

011 のコンテナを起動した状態で、設定の画面だけを確かめる。トークンの値には、テスト用のダミー文字列を使う。

## 起動

```bash
docker build -t task-multi-tracker .
docker run --rm -p 127.0.0.1:8080:8080 -v task-multi-tracker-data:/data \
  -e GITHUB_TOKEN_A=dummy-token-for-test task-multi-tracker
```

## 確かめること

| 確かめること | 手順 | 期待 |
| --- | --- | --- |
| 案件を足す(SC-001、US1) | `http://127.0.0.1:8080/settings` を開き、案件の名前、キー、`https://github.com/org/app` を入れて保存する | 案件の一覧に並ぶ |
| 残る(SC-002) | コンテナを止め、同じ `-v` で起動し直す | 案件が残っている |
| 割り当てと「ある」(US2) | `urlPrefix` に `https://github.com/org/`、環境変数の名前に `GITHUB_TOKEN_A` を入れて保存する | 名前の横に「ある」 |
| 「ない」(US2) | 名前を `GITHUB_TOKEN_B` にして保存する | 名前の横に「ない」。コンテナの起動し直しが要る、の1行 |
| 値が出ない(SC-004) | 保存先の SQLite、`GET /api/settings`、`GET /api/env-presence`、コンテナのログを `dummy-token-for-test` で探す | 1件も見つからない |
| 間違い(SC-003) | URL に `ftp://x`、2つ目の案件に同じキーを入れて保存する | 保存されず、項目の横に理由。入れた内容は残る |
| 外に出ない(SC-005) | 保存と画面を開く間、偽の外部サーバーのアクセスを数える | 0件 |
| 版の違い(SC-006、US4) | 2つのタブで開き、片方で保存し、もう片方の変更を保存する | 409。読み直すか、残すかを選べる |
| 上限 | 案件1,000行、取得元1,000個の設定を `PUT` する。1,001行にして `PUT` する | 上限いっぱいは 200。超えると 422 で何も書かれない |

## 自動で確かめる

```bash
pnpm run test
pnpm run test:e2e
```

E2E のテストの名前は、`docs/機能-設定の編集.md` の id(`edit-settings/...`)にそろえる。
