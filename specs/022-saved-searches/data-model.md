# Data Model: 検索条件を保存して案件ごとに開く

## SavedSearch

案件ごとの保存条件。検索ボックスで選んだキーワードを、利用者が名前を付けて後から再利用する。

| 項目 | 型 | 必須 | 決まり |
| --- | --- | --- | --- |
| `id` | 整数 | はい | 保存条件を URL から指す識別子。削除後に再利用しない |
| `projectId` | 整数 | はい | `projects.id`。案件が消えたら保存条件も消す |
| `position` | 整数 | はい | 作成順。同じ案件の中で重ならない |
| `name` | 文字列 | はい | 前後の空白を取り除いた1〜100文字。同じ案件で大文字小文字を区別せず重ならない |
| `keywords` | `Keyword[]` | はい | `assignee`、`milestone`、`tag`のいずれか。各種類10件まで |

## Keyword

既存の `src/core/search.ts` が使う検索条件の値。保存条件に入るのは次の形だけである。

```ts
interface Keyword {
  kind: "assignee" | "milestone" | "tag";
  value: string;
}
```

`value` は空でない文字列とし、同じ `kind` と大文字小文字を区別しない同じ値は1つにする。
保存時に候補の現在の存在を確認しない。課題の控えが更新されると、保存した値に一致する課題が一時的に0件になることがある。

## Relationships

```text
projects 1 ──── * saved_searches
```

`projects.id` を `saved_searches.project_id` が参照し、`ON DELETE CASCADE` で案件削除時に条件も削除する。
保存条件は設定 JSON と別のライフサイクルを持つため、`settings_meta.revision` の増加対象にしない。

## SQLite shape

新しいマイグレーション `src/db/migrations/0004_saved_searches.sql` で次を作る。

```sql
CREATE TABLE saved_searches (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  keywords TEXT NOT NULL
);

CREATE UNIQUE INDEX saved_searches_project_name
  ON saved_searches (project_id, name COLLATE NOCASE);
```

アプリケーション側でも trim 後の名前と大文字小文字を区別しない名前を検査し、既存 DB の直接変更で不正な行があれば画面へ値を出さずに無視して通知する。
`keywords` は JSON として読み、形が違う行を使わない。SQL の JSON 拡張は前提にせず、既存のアプリケーション側の検査で扱う。

## Lifecycle

1. Web API が現在の `Keyword[]` と名前を検査する。
2. DB トランザクションで案件の最大 `position` の後ろへ追加する。
3. ナビゲーションの再取得で作成済みの名前とキーワードを表示する。
4. 削除 API は行を削除し、削除した値を一度だけ Web 画面へ返す。
5. 元に戻す操作は削除値を通常の作成 API へ渡し、新しい `id` と作成位置で保存する。
6. 元に戻す通知が消えた後は、削除済みの値を保持しない。

保存条件の変更は作成後には行わない。名前やキーワードを変える場合は、別の保存条件を作って古いものを削除する。
