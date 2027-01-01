# Data Model: 課題の画面から担当者を名寄せする

## Task assignee choice

課題の画面で選べる担当者の表示単位。既存の `TaskView.assigneeNames` の表示名に、選択対象となる元の表記を結び付ける。

| Field | Type | Rules |
| --- | --- | --- |
| `displayName` | string | 現在の名寄せ結果の表示名。画面では文字として表示する |
| `spellings` | string[] | 表示名を構成する元の表記。重複なし、空文字なし。対応表の人はその人の全表記、自動の組は組の全表記 |

- 1つの課題に同じ表示名が複数回現れる場合は1つにまとめる。
- 課題の担当者が空なら選択肢を作らない。
- `spellings` は画面へ渡すための値であり、課題の控えへ保存しない。
- 既存の `assigneeNames` と一致する順序を保ち、現在の担当者表示と検索・集計の意味を変えない。

## Name matching handoff

課題の画面から設定の画面へ、選択した表記を同じブラウザーのタブ内だけで渡す一時データ。

| Field | Type | Rules |
| --- | --- | --- |
| `version` | literal | 受け渡しデータの形を識別する。未知の値は破棄する |
| `kind` | literal | 今回は `assignee` のみ。後続の `milestone` を追加できる形にする |
| `spellings` | string[] | 重複を除いた表記。空文字、非文字列、上限超過は無効 |

Lifecycle:

1. 名寄せ中に表示名を選択すると、選択肢の `spellings` を重複なしで集める。
2. 「名寄せを保存」で `kind` と `spellings` を `sessionStorage` に書き、`/settings` を開く。
3. 設定の初期読み込み完了後、`kind` が `assignee` のデータだけを検査する。
4. 検査を通ったら、`members` の下書きに `{ name: "", accounts: spellings }` を追加し、担当者タブを選ぶ。
5. 下書きへ反映した直後に `sessionStorage` のデータを削除する。
6. 設定を保存しなければ、既存の設定画面と同じく下書きと一時データは失われる。

Security and display rules:

- 表記は URL、履歴、ログ、外部サービスの要求に入れない。
- `sessionStorage` の読み書き失敗や形の違いは、現在の設定を変更せず安全に扱う。
- 表記と名前は HTML として解釈しない。
- 設定保存時の長さ、重複、他の設定項目の検査は既存の `PUT /api/settings` の契約を使う。

## Persisted entities

新しい永続エンティティ、DB テーブル、API は追加しない。保存されるのは、利用者が名前を入力して既存の設定保存を押した後の `members` と `member_accounts` の行だけである。
