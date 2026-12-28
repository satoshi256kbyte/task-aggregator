# 保存した検索条件の HTTP 契約

画面とサーバーの間の JSON 契約。既存の Host/Origin、認証スロット、JSON の Content-Type 検査を通る。
保存条件の API は Web 画面からだけ使い、MCP の経路には追加しない。

## ナビゲーションの応答

既存の `GET /api/state` に範囲のクエリがないとき、各案件に `savedSearches` を含める。

```json
{
  "projects": [
    {
      "name": "案件A",
      "savedSearches": [
        {
          "id": 3,
          "name": "今週の担当分",
          "keywords": [
            { "kind": "assignee", "value": "山田 太郎" }
          ]
        }
      ]
    }
  ]
}
```

`id`、`name`、`keywords` は、保存条件の検査を通った行だけを返す。作成順で並べる。
MCP の `projects` と `board` の応答は変えない。

## 作成

`POST /api/saved-searches`

要求:

```json
{
  "project": "案件A",
  "name": "今週の担当分",
  "keywords": [
    { "kind": "assignee", "value": "山田 太郎" },
    { "kind": "tag", "value": "重要" }
  ]
}
```

成功時は `201` を返す。

```json
{
  "id": 3,
  "project": "案件A",
  "name": "今週の担当分",
  "keywords": [
    { "kind": "assignee", "value": "山田 太郎" },
    { "kind": "tag", "value": "重要" }
  ]
}
```

サーバーは名前を trim してから保存する。`keywords` が空の配列であることは受け付けるが、空のキーワード値、
知らない `kind`、種類内の重複、1種類あたり10件を超えるキーワードは断る。
名前は trim 後の1〜100文字とし、同じ案件では大文字と小文字を区別せず重ならない。

形または検査の失敗は `422` を返す。

```json
{
  "errors": [
    { "path": "name", "code": "name-length" }
  ]
}
```

名前の重複は `name-duplicate` とする。キーワードの間違いは、`keywords[0].kind` のような場所と、形または上限を示す
コードで返す。応答には入力された名前やキーワードの値を含めない。
知らない案件は `404`、DB または予期しない失敗は既存の `500` の形で返す。

## 削除

`DELETE /api/saved-searches/<id>?project=<project-name>`

成功時は `200` を返す。

```json
{
  "id": 3,
  "project": "案件A",
  "name": "今週の担当分",
  "keywords": [
    { "kind": "assignee", "value": "山田 太郎" }
  ]
}
```

削除はすぐに行い、確認を求めない。応答は Web 画面が元に戻す操作を出すためだけに使う。
サーバーは管理ツールへ通信しない。

知らない識別子、または別の案件に属する識別子は `404` とし、別の案件がその識別子を持つことを明らかにしない。

## 元に戻す

元に戻す操作は、削除の応答にある `project`、`name`、`keywords` を `POST /api/saved-searches` に渡す。
新しい識別子で作成する。同じ案件で名前が先に使われていた場合は `name-duplicate` の `422` を返し、既存の条件を上書きしない。
画面は元に戻せなかったことを通知し、ナビゲーションを読み直す。

## 課題の画面の URL

保存した検索のナビゲーションリンクは次の形にする。

```text
/?project=<project-name>&savedSearch=<id>
```

画面はナビゲーションの応答から識別子を解決し、案件全体を開き、保存条件のキーワードを現在の札にする。
`savedSearch` は `GET /api/state`、`POST /api/refresh`、外部管理ツールの要求へ送らない。

識別子が存在しない、または別の案件に属するときは、画面に警告を出し、キーワードなしの課題画面を代わりに表示しない。
