# Research: Web の課題の画面の見せ方の切り替え

調べた日: 2026-12-27。決めは [plan.md](plan.md)、作り方は [docs/](../../docs/README.md) に従う。

## R1 ガントの横軸を日付の範囲にする

- Decision: `src/core/gantt.ts` に、範囲(`DateRange`)を渡して、棒の左端と幅(%)を決める関数を足す。範囲の外へはみ出す棒は、端で切る。
  イナズマ線は、既存の `lightning` に、範囲の `from` と `to` を `layout` として渡す。
- Rationale: 既存の `ganttLayout` は、タスクの日付から期間を決める。docs/画面構成.md は、ガントの横軸を日付の範囲の日と決めている。
- Alternatives considered: `ganttLayout` を書き換える → 拡張機能の画面が変わる。却下(拡張機能は消すまで今のまま)。

## R2 チャートの描き方

- Decision: Preact で SVG と要素を描く。ライブラリは足さない。ガントの行の高さは決めておき、イナズマ線の縦の位置を行の数で測る。
- Rationale: 拡張機能の `src/webview/render.ts` が同じ形で描いていて、決まり(行の高さ、端の扱い)がそのまま使える。constitution VI。
- Alternatives considered: チャートのライブラリ → 依存が増え、イナズマ線のような独自の線を描くのに合わない。却下。

## R3 tags と milestones と、控えの作り直し

- Decision: `Task` に `tags`(50件)と `milestones`(20件)を足す。どちらも1件100文字まで、空を捨て、重なりを1つにする。
  アダプターは docs/外部API.md の項目から取る(GitHub と GitLab はラベルと `milestone.title`、Backlog は `category[].name` と `milestone[].name`、
  CSV は `カテゴリー名` と `マイルストーン`)。マイグレーション `0003` は、控えのテーブルを消して作り直す。
  `migrate` は適用した版を返すので、`main` は、控えを作り直す版(0003)が当たったときに `cacheRebuilt` を真にする。
- Rationale: docs/データ構造.md「マイグレーション」が、`tags`、`milestones`、`assignees` を足すマイグレーションで控えを作り直すと決めている。
  古い控えにはタグがなく、更新は変わった課題だけを取るため。
- Consequence: 拡張機能の `cache.json` は、`tags` と `milestones` がなければ空の配列として読む(拡張機能は 015 で消す)。
- 注意: 既存の `src/core/tags.ts` の `Tag` は、PR と MR の状態の札のこと。課題のタグ(`Task.tags`)とは別の物で、名前が近い。
  新しい関数とテストでは、課題のタグを「ラベル」と言い換えずに `tags`、状態の札を「状態の札」と書き分ける。

## R4 検索ボックス

- Decision: `src/core/search.ts` に、候補(見せている範囲のタスクの、名寄せしたあとの担当者、マイルストーン、タグ。種類ごとに件数の多い順、
  同じなら辞書順に10件まで。大文字と小文字を区別しない)と、当てはまり(違う種類はすべて、同じ種類はどれか)を置く。
  担当者は、`BoardTask.assigneeNames`(名寄せしたあと)で比べる。画面へは、タスクごとに `tags` と `milestones` も送る。
- Rationale: docs/画面構成.md の検索ボックスの決まりのとおり。画面の中だけで行い、API は呼ばない。

## R5 見せ方の既定

- Decision: ページを開いたときはガント。013 の E2E のうち、一覧の行を読むものは、一覧へ切り替えてから読むように直す。
- Rationale: docs/画面構成.md「状態は保存しない。ページを開くたびに、ガントを出す」。

## 未解決

なし。
