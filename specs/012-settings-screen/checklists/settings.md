# Requirements Quality Checklist: ダッシュボードでの設定の編集(settings)

**Purpose**: 要件の書き方の質を確かめる(実装の確認ではない)
**Feature**: [spec.md](../spec.md)、[plan.md](../plan.md)

各項目は、見直しの結果(対応)を右に書く。チェックは見直す人が付ける。

## Requirement Completeness

- [x] CHK001 案件、割り当て、対応表のそれぞれに、追加、直し、削除が書かれているか [Spec §FR-002〜FR-004] → 書かれている
- [x] CHK002 更新が動いている間の保存が書かれているか [Gap] → Edge Cases に足した(research R-09)
- [x] CHK003 キーボード操作と読み上げの要件が書かれているか [Gap, docs/画面構成.md] → FR-017 に足した
- [x] CHK004 画面の文字を HTML として解釈させない要件が書かれているか [Gap, constitution I] → FR-018 に足した
- [x] CHK005 `csv` の取得元の扱い(トークン不要)が書かれているか [Spec Edge Cases] → 書かれている

## Requirement Clarity

- [x] CHK006 「保存していない変更」の範囲が決まっているか [Clarity] → 3つの表のどれかの下書きが、最後に読んだ設定と違うこと(Clarifications の保存の単位)
- [x] CHK007 「値がある」の意味が決まっているか [Spec Edge Cases] → 空でない文字列。空は「ない」
- [x] CHK008 上限の数が決まっているか [Spec §FR-016] → 各表1,000行、1行1,000個、4,096文字

## Requirement Consistency

- [x] CHK009 環境変数の有無の入口が、docs で1つに決まっているか [Conflict, docs/画面構成.md] → 2か所にある。plan の Design Feedback 1行目
- [x] CHK010 422 と 409 の応答の形が docs にあるか [Gap] → ない。plan の Design Feedback 2行目
- [x] CHK011 `service` が空のときの保存の形が docs にあるか [Gap] → ない。plan の Design Feedback 3行目
- [x] CHK012 外での変更に気づく仕組みが docs にあるか [Gap] → ない。plan の Design Feedback 4行目(research R-08)
- [x] CHK013 spec の FR が、製品の記述のシナリオ id と合っているか [Traceability] → 冒頭の表の6つに、FR-001〜FR-013 が対応する

## Acceptance Criteria Quality

- [x] CHK014 各ユーザーストーリーに、独立して確かめる方法があるか [Measurability] → 書かれている
- [x] CHK015 成功基準が数で測れるか [Spec §SC-001〜SC-006] → 測れる。SC-001 だけは「画面だけでできる」という有無の判定

## Edge Case Coverage

- [x] CHK016 値が空の環境変数、起動し直し、名前の上限超えが書かれているか [Spec Edge Cases] → 書かれている
- [x] CHK017 同じ URL の頭、重なる名前とキー、不正な環境変数の名前が書かれているか [Spec §FR-003、FR-007、US3] → 書かれている

## Non-Functional

- [x] CHK018 トークンの値が出ない場所(画面、API、保存先、ログ)が全部挙がっているか [Spec §FR-008、SC-004] → 挙がっている
- [x] CHK019 トークンの送り先を書き換えられるリスクが記録されているか [Risk] → plan の Constitution Check の「残るリスク」。docs/セキュリティ.md が許容
- [x] CHK020 読み取り専用(MCP から設定を変えられない)が要件になっているか [Spec §FR-013] → 書かれている

## Findings Disposition

| 指摘 | 対応 |
| --- | --- |
| CHK002、CHK003、CHK004 | spec に足した(FR-017、FR-018、Edge Cases) |
| CHK009〜CHK012 | docs の欠けと重なり。plan の Design Feedback の4行。設計 PR で直す(`tasks` の前に必要) |
| CHK019 | 許容済み。この機能では変えない |
