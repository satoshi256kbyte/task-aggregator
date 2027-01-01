# Research: 課題の親子関係

## R-01 Backlog APIの親課題

- Decision: Backlog APIの課題応答にある`parentIssueId`を使い、親課題の詳細取得は追加しない。
- Rationale: 課題取得の応答だけで親課題IDが得られ、更新の呼び出し数を課題ごとに増やさずに済む。`null`は親なしとして扱える。
- Alternatives considered: 親課題ごとに`GET /issues/:issueIdOrKey`を追加する方法は、課題数に比例して呼び出しが増えるため採用しない。
- Source: [Backlog Get Issue](https://developer.nulab.com/docs/backlog/api/2/get-issue/)

## R-02 Backlog CSVの親課題列

- Decision: CSVに`親課題`または`親課題キー`が存在するときだけ読み、同じCSVの課題キーへ解決する。列がないCSVは従来どおり読み込む。
- Rationale: CSVの取得元は通信せず、利用者が出力した列の有無を尊重する必要がある。親課題が解決できない行をCSV全体のエラーにすると、既存の課題表示まで失われる。
- Alternatives considered: 親課題列を必須にする方法は、既存のCSVと親子関係を含まないCSVを読めなくするため採用しない。
- Source: [Backlogデータをダウンロードして保管](https://support-ja.backlog.com/hc/ja/articles/360035644854-%E3%83%87%E3%83%BC%E3%82%BF%E3%82%92%E3%83%80%E3%82%A6%E3%83%B3%E3%83%AD%E3%83%BC%E3%83%89%E3%81%A7%E3%81%8D%E3%81%BE%E3%81%99%E3%81%8B%EF%BC%9F-6a42f89957ebebf6f60e23e8)

## R-03 GitHubの親子課題取得

- Decision: 既存の課題一覧の応答にある`parent_issue_url`から、同じリポジトリの課題だけに親IDを付ける。追加の呼び出しは足さない。
- Rationale: 公式のIssueの応答に`parent_issue_url`(親なしは`null`)があり、既存のGitHubアダプターが取る一覧だけで親が分かる。呼び出し数も失敗の境界も増えない。
- Alternatives considered: `GET .../issues/{n}/parent`を課題ごとに呼ぶ方法と、`.../sub_issues`を課題ごとに呼ぶ方法は、呼び出し数が課題数に比例するため採用しない。GraphQLは既存のREST経路と別の認証・エラー処理を増やすため採用しない。
- Risk: 親だけの付け替えで`updated_at`が変わるかは公式に書かれていない。差分更新で届かないときは全部取り直しで直る。
  応答に値が入ることは、実装の最初に実物で確かめる。
- Source: [GitHub REST API endpoints for issues](https://docs.github.com/en/rest/issues/issues)、
  [GitHub REST API endpoints for sub-issues](https://docs.github.com/en/rest/issues/sub-issues)

## R-04 GitLabの親子候補

- Decision: GitLabのエピック、タスク、課題リンクを今回の親子関係として取得しない。
- Rationale: エピックはPremium/Ultimate向けで、複数階層のエピックはUltimate向け。タスクはFreeにもあるが、現在の課題一覧とは別のWork Itemで、共通`TaskKind`へ含めるには別の設計が要る。
  課題リンクの`relates_to`、`blocks`、`is_blocked_by`は親子ではない。
- Alternatives considered: Work Item GraphQLのhierarchy widgetを課題ごとに読む方法は、実験的なAPIを現在のREST取得へ追加し、呼び出し数と権限・可視性の差を増やすため採用しない。課題リンクを親子と見なす方法は意味を変えるため採用しない。
- Sources: [GitLab Epics](https://docs.gitlab.com/user/group/epics/)、[GitLab Tasks](https://docs.gitlab.com/user/tasks/)、
  [GitLab Issue links API](https://docs.gitlab.com/api/issue_links/)、
  [Migrate epic APIs to work items](https://docs.gitlab.com/api/graphql/epic_work_items_api_migration_guide/)

## R-05 保存の形と再取得

- Decision: `Task.parentId`とSQLiteの`tasks.parent_id`を追加し、キャッシュを作り直すマイグレーションを入れる。親子関係は課題取得の更新・全部取り直しの中だけで取る。
- Rationale: 親子関係はガント、一覧、集計の入力に必要な課題属性であり、画面を開くたびの外部通信を避けるため控えに保存する。既存キャッシュに親IDがない状態を差分更新だけで埋めると、未変更課題の関係が残るため、全件取り直しを案内する。
- Alternatives considered: 親子関係を毎回本文やコメントから推測する方法は正式な関係を失い、画面表示で通信する方法はconstitution IIIに反するため採用しない。

## R-06 表示木と不完全な入力

- Decision: 親課題の表示範囲内でだけ木を作り、親がない・見えない・不正な課題は最上位に置く。循環は表示時に関係を外し、ID順で決定する。表示深さは親課題、子課題、PR/MRの3階層に固定し、孫にあたる課題は最上位に置く。「子課題を隠す」は親課題の下に並ぶ子課題だけに効く。
- Rationale: 絞り込みや取得上限で親が見えない状況でも課題を隠さず、入力順に左右されない有限の表示にするため。
- Alternatives considered: 親が見えない子を隠す方法は課題を失わせるため採用しない。無制限に深く表示する方法は既存の`aria-level`と画面の高さを保証できないため採用しない。

## R-07 集計対象

- Decision: バーンダウンと進捗横棒は、表示対象の`kind`が`issue`の課題を親子関係にかかわらずすべて数える。
- Rationale: 現在の集計契約を維持し、子課題表示スイッチが件数を変える副作用を避ける。親課題を作業項目から除外する意味はサービスごとに異なり、自動判定しない。
- Alternatives considered: leaf issueだけを数える方法は、Backlog/GitHub/GitLabで親課題の意味が異なるため、利用者の期待を一律に決める情報が不足している。将来、工数や課題種別を扱う設計で再検討する。
