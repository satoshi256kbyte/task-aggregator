# Quickstart: コンテナで動く Web アプリの土台

実装のあとに、この機能を確かめる手順。Docker は、Colima を使う Mac では `colima status` で起動を確かめてから使う。

## 1. 手元でビルドして起動する

```bash
docker build -t task-multi-tracker .
docker run -d --name task-multi-tracker \
  -p 127.0.0.1:8080:8080 \
  -v task-data:/data \
  task-multi-tracker
```

| 確かめること | 期待 |
| --- | --- |
| `docker ps` の状態 | 少しして `healthy` になる |
| ブラウザで `http://127.0.0.1:8080/` | 左にナビゲーション、右に案件がないことを伝える文 |
| `http://localhost:8080/` | 同じ画面 |
| `http://127.0.0.1:8080/nothing` | 画面の枠の中で、見つからないことが出る |

## 2. 設定がボリュームに残る

```bash
curl -s http://127.0.0.1:8080/api/settings
```

`revision` が 0 の空の設定が返る。次に、返った `revision` を使って保存する。

```bash
curl -s -X PUT http://127.0.0.1:8080/api/settings \
  -H 'Content-Type: application/json' \
  -d '{"revision":0,"projects":[{"name":"試験","sources":["https://github.com/org/repo"]}],"credentials":[],"members":[]}'
docker rm -f task-multi-tracker
docker run -d --name task-multi-tracker -p 127.0.0.1:8080:8080 -v task-data:/data task-multi-tracker
curl -s http://127.0.0.1:8080/api/settings
```

保存した案件が、`revision` 1 で読み戻せる。

## 3. 守りを確かめる

| 操作 | 期待 |
| --- | --- |
| `curl -s -H 'Host: evil.example' http://127.0.0.1:8080/api/settings` | 403 |
| `curl -s -H 'Origin: https://evil.example' -X PUT ...`(上の `PUT`) | 403。設定は変わらない |
| `curl -s -X PUT -H 'Content-Type: text/plain' ...` | 415 |
| `curl -s -H 'Host: evil.example' http://127.0.0.1:8080/healthz` | 200(ガードの対象にしない) |
| `-p 127.0.0.1:9090:8080` で起動し、`http://127.0.0.1:9090/` | 画面の枠が出る |

## 4. 新しい版のデータを壊さない

アプリが知っている最新より新しい `schema_migrations` の行を持つ DB を `/data` に置いて起動すると、
何も書かずに終了し、理由がログに出る(自動のテストで確かめる)。

## 5. 停止

```bash
docker stop task-multi-tracker
docker inspect -f '{{.State.ExitCode}}' task-multi-tracker
```

10 秒以内に終わり、終了コードは 0。

## 自動で確かめるもの

| 層 | 確かめること | 対応 |
| --- | --- | --- |
| ユニット | 環境変数の検査、設定の保存の検査、Host と Origin の照合 | FR-010、FR-012、FR-015 |
| プロパティ | 許可リストにない `Host` と `Origin` は、すべて断られる。保存して読み戻すと同じ。同じマイグレーションを2回当てても同じ | SC-002、SC-003 |
| DB(実 SQLite) | 空のボリュームで作られる。古い版が上がる。新しい版を断る。保存が途中で失敗したら何も書かない | FR-006、FR-008、FR-009 |
| ルート(`app.request()`) | 経路ごとの状態、認証の場所を差し替えたときの断り、`/healthz` はガードと認証の前、トークンの値が応答とログにない | FR-004、FR-007、FR-011 |
| 画面(jsdom) | ナビゲーションと、案件がない一覧の文 | FR-003 |
| CI の `image` ジョブ | hadolint、ビルド、起動、`/healthz`、非 root、`docker stop` が 10 秒以内で終了コード 0 | FR-013、FR-014、FR-016 |
