# Research: Web の課題の画面

調べた日: 2026-12-26。決めは [plan.md](plan.md)、作り方は [docs/](../../docs/README.md) に従う。

## R1 更新と全部取り直しの進行を、そのまま使えるか

- Decision: 使える。`src/extension/refresh.ts` と `refetch.ts` は `vscode` を import せず、取得、トークン、時刻を `RefreshDeps` で受け取る。
  `src/server/sync/` に移し、拡張機能の `commands.ts` はそこから import する。
- Rationale: 統合(`mergeDiff`、`mergeFull`)、上限、コメント、PR と MR の状態の読み直し、CSV の読み取りの決まりが、そのまま使える。
  ユニットとプロパティのテストも、そのまま通る。
- Consequence: 送る前の確かめ(`needsConfirmation`、`confirmDestination`)は、Web では常に「要らない」を渡す。
  製品の記述から、新しい送り先の確かめのシナリオは外れている(設計 PR #68)。拡張機能では、いままでどおり使う。
- Alternatives considered: Web 用に書き直す → 同じ決まりを2か所に持つ。却下。

## R2 控えの形

- Decision: 進行の論理は、いまの `CacheFile`(`sources` の中に取得元ごとの `SourceCache`)を受け取り、返す。
  `src/db/cache-read.ts` が SQLite から `CacheFile` を作り、`cache-write.ts` が `CacheFile` の取得元ごとに書く。
- Rationale: 論理に手を入れずに、保存先だけを替えられる。`version` は SQLite では使わず、マイグレーションの版が代わる。
- Details:
  - `RefetchProgress.seenIds` は、読むときに `seen_in_refetch` が 1 のタスクの `id` から作り、書くときに印へ戻す。
  - `review` は3列。`refs` と `commentRefs` は `task_refs` の `from_comment` で分ける。
  - 書くのは、変わった取得元だけでよいが、まずは更新か全部取り直しの対象になった取得元を、取得元ごとに入れ直す。
  - どの案件も使っていない取得元は、書くときに消す(`saveCache` の `usedKeys` と同じ決まり)。

## R3 範囲と状態

- Decision: `GET /api/state?project=<名前>&service=<サービス>&source=<キー>` で、既存の `buildState` の結果に `openUrl` を足して返す。
  範囲のクエリがなければ、ナビゲーションの案件の一覧だけを返す(設計 PR が要る。plan の Design Feedback)。
- Rationale: ナビゲーションの名前(取得元の名前、デフォルトでないホストの印)は、サーバーの `parseSource` が作る。画面で作り直さない。

## R4 元の課題を開く URL

- Decision: 拡張機能の `resolveOpenableUrl`(`src/extension/open-task.ts`)の条件(`https://`、ホストが取得元と同じ、ユーザー情報なし)を、
  `src/core/` に移して使い、`state` のタスクごとに `openUrl` を付ける。条件に合わなければ付けない。
- Rationale: [docs/画面構成.md](../../docs/画面構成.md#http-api) の「`openUrl`」のとおり。画面は URL を作らない。

## R5 呼び先の上書き

- Decision: `src/config/env.ts` が `BACKLOG_API_BASE_URL`、`GITHUB_API_BASE_URL`、`GITHUB_GRAPHQL_URL`、
  `GITLAB_API_BASE_URL` を読み、
  `http://127.0.0.1`、`http://localhost`、`https://` だけを受け付ける。アダプターは、上書きがあればそのホストを `allowedHost` にする。
  GitLab の GraphQL は、`GITLAB_API_BASE_URL` の末尾の `/api/v4` を `/api/graphql` に替えたもの(設計 PR が要る)。
- Rationale: [docs/外部API.md](../../docs/外部API.md#呼び先の上書き) が、テストのための唯一の入口と決めている。

## R6 裏で進める更新と、更新の様子

- Decision: `src/server/refresh-job.ts` が、プロセスの中に1つの更新の様子を持つ。`POST` は様子を `running` にして 202 を返し、
  `refreshSources` か全部取り直しの進行を、`await` せずに始める。取得元が1つ終わるたびに `done` を増やす。
  終わったら(失敗しても)`running` を外し、控えの課題が変わっていれば `generation` を増やす。更新と全部取り直しで共有し、2回目は 409。
- Rationale: [docs/全体構成.md](../../docs/全体構成.md) と [docs/画面構成.md](../../docs/画面構成.md#http-api) のとおり(設計 PR #90)。
  1プロセスなので、DB に持たなくてよい。Node の1つのスレッドで、取得は通信を待つ間にほかの要求へ答えられる。
- Details:
  - 「変わった」は、保存した取得元のタスクの中身(並びを除く)が、前と違うこと。`fetchedAt` だけの変化では増やさない。
  - 起動したときの `generation` は、`source_cache` の `fetched_at` の最大値から作る。開き直した画面と比べるのは、増えたかどうかだけ。
  - 裏の処理の例外は、`failed` に種類だけ入れ、ログは 011 の消す仕組みを通す。未処理の Promise の拒否を残さない。
- Alternatives considered: ワーカースレッドで進める → SQLite の接続と設定をスレッドの間で渡す手間に見合わない。却下。
  SSE で知らせる → 011 の Host と Origin の検査の外に長い接続を持つことになる。問い合わせで足りる。却下。

## R7 担当者をすべて持つ

- Decision: 共通のタスクの `assignee` を `assignees`(配列)にする。Backlog は担当者が1人なので、1つの配列にする。
  GitHub と GitLab は、取れた担当者をすべて入れる(上限は docs のとおり 20)。`task_assignees` に、並びの順(`position`)で書く。
- Rationale: 設計 PR #87。名寄せは担当者ごとに行い、一覧の担当の列は、名寄せした名前を読点でつないで出す。
- Consequence: 拡張機能の画面も `assignees` を読むように直す(型が変わるため)。拡張機能の一覧も、名寄せした名前を読点でつないで出す。
  拡張機能の控え(`cache.json`)は、前の形の `assignee` も読み、1人の配列にする。

## R8 日付の範囲

- Decision: `src/core/date-range.ts` に、既定の範囲(今日の14日前から28日後)、範囲の日数でのずらし、タスクの当てはまりを置く。
  今日は、画面がブラウザーの地域の日付で渡す。範囲は画面の中だけに持ち、サーバーへ送らない。
- Rationale: 設計 PR #88。開始日か期限の片方だけなら、その1日。期限が範囲の始まりより前で完了していないものは当てはまる。
  日付を持たないものは、いつも当てはまる。

## R9 リンクのコピー

- Decision: `src/core/task-links.ts` に、題名の `\`、`[`、`]` を逃がし、改行を空白にして、`[題名](URL)` と `- [題名](URL)` の行を作る関数を置く。
  画面は `navigator.clipboard.writeText` で書き、使えないか失敗したら知らせる。選択はタスクの `id` の集合で、見えなくなったものを外す。
- Rationale: 設計 PR #89。URL は `openUrl` だけを使う。`openUrl` のないものは飛ばして数える。
- Consequence: 011 のコンテナは `127.0.0.1` で開くので、ブラウザーの安全な場所になり、クリップボードが使える。

## 未解決

なし。
