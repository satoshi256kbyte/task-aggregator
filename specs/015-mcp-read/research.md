# Research: MCP で案件と課題を読む

## R1 SDK とトランスポート

- Decision: `@modelcontextprotocol/sdk` 1.32.3(2026-12-17 公開、いまの最新)と、その peer の `zod` 4.6.7。
  トランスポートは `WebStandardStreamableHTTPServerTransport` を、`sessionIdGenerator: undefined`(セッションなし)と
  `enableJsonResponse: true`(SSE を使わず JSON で返す)で使う。要求ごとに `McpServer` とトランスポートを作り、Hono の `c.req.raw` を渡す。
- Rationale: docs/MCP.md は、Streamable HTTP だけで、セッションを持たないと決めている。このトランスポートは Web 標準の `Request` と
  `Response` を扱うので、Hono にそのまま載る。読むだけで通知を流さないので、SSE は要らない。
- Alternatives considered: Node の `StreamableHTTPServerTransport` → Node の `IncomingMessage` を要り、Hono と合わない。却下。
  セッションを持つ → 保持する状態がない。docs と食い違う。却下。

## R2 読む関数の渡し方と import の境界

- Decision: `src/mcp/server.ts` は、読む関数の口(`McpReader`)を受け取って MCP のサーバーを作る。口は `src/server/app.ts` が、
  画面と同じ `buildNav` と `buildBoard` で作って渡す。`src/mcp/` が import できるのは `src/core/` と SDK と `zod` だけにし、
  ESLint の `no-restricted-imports` で `adapters`、`db`、`server`、`extension`、`web`、`webview`、`storage` を止める。
- Rationale: 取得元ごとのエラーは、控えではなくサーバーのメモリ(`SyncMemory`)にある。画面と同じ関数で作れば、課題の並び、名寄せ、
  開いてよい URL、エラーが画面と同じになる。`src/mcp/` が `db` を直接読まないので、書く関数を使う道もなくなる。
  docs/全体構成.md の「`mcp` が import できるのは、`db` の読む関数、`core`、`config` だけ」より狭く、決まりの中に収まる。
- Alternatives considered: `src/mcp/` が `db` の読む関数を直接使う → エラーのメモリを別に渡す必要があり、画面と作り方が分かれる。却下。

## R3 ページ送り

- Decision: `cursor` は、次の位置(何件目から)と、入力の指紋と、控えの `generation` を入れた JSON を base64url にした文字列。
  入力(案件、サービス、取得元、完了の有無、担当者、マイルストーン、タグ、`limit`)が違うか、`generation` が変わっていたら、断る。
- Rationale: docs/品質.md は、`cursor` をたどると全件が重なりなく1回ずつ出ることを、プロパティテストで確かめると決めている。
  途中で更新が終わって並びが変わると、重なりや抜けが出るので、そのときは最初から読み直させる。
- Alternatives considered: タスクの `id` を `cursor` にする → 並びが期限の順なので、更新で位置が動くと抜ける。却下。

## R4 出力の形

- Decision: ツールは `structuredContent` に JSON を返し、あわせて `content` に、同じ JSON を文字列にした1件を入れる。
  `outputSchema` は持たない。タスクの形を zod でもう1つ書くと、`BoardTask` と二重に持つことになるため(MCP の仕様は、
  `outputSchema` なしの `structuredContent` を許す)。
  タスクは、画面へ送るタスク(`BoardTask`)から、`assigneeTip` を外し、`openUrl` のクエリとフラグメントを外して `url` にしたもの。
  失敗は `isError: true` と、`{ error: "not-found" | "invalid-cursor" }` の形で返す。
- Rationale: docs/MCP.md は、構造化した JSON で返し、外から来た文字列を文の中に混ぜないと決めている。`structuredContent` を読まない
  クライアントのために、文字列にした JSON も返す(MCP の仕様の勧め)。URL のクエリは出力に入れない(docs/MCP.md)。
  `assigneeTip` は元の表記を含むので、元の表記を入れない決まり(設計 PR #99)に合わせて外す。
- Alternatives considered: 文で要約して返す → 外から来た文字列が文に混ざる。却下。

## R5 範囲と並び

- Decision: `list_tasks` は、日付の範囲で絞らない。案件、サービス、取得元、完了の有無、担当者、マイルストーン、タグで絞り、
  画面と同じ並び(`buildState` が並べた順)で返す。つながりは、そのページの課題か PR に触れる組だけを添える。
- Rationale: 日付の範囲は画面の操作で、製品の記述は MCP に範囲を決めていない。docs/MCP.md の入力にもない。

## R6 E2E

- Decision: `test/e2e-web/read-with-mcp/` に、SDK の `Client` と `StreamableHTTPClientTransport` で、起動したアプリの `/mcp` を呼ぶ
  Playwright のテストを3つ置く。控えは、Web の E2E と同じく、画面の「更新」で作る。
- Rationale: docs/品質.md は、MCP の E2E を、MCP のクライアントとして、機能のシナリオの id にそろえると決めている。
  Web の E2E のアプリと偽のサーバーを、そのまま使える。

## 未解決

なし。
