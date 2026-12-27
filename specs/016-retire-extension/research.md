# Research: VS Code 拡張機能をやめる

## R1 消すもの

- Decision: 次を消す。

  | 種類 | 消すもの |
  | --- | --- |
  | コード | `src/extension/`、`src/webview/`、`src/storage/`、`src/core/quick-pick-text.ts`、拡張機能だけが使う関数(`src/config/settings.ts` の `settings.json` を読む部分など。消したあと、使われなくなったものを確かめて消す) |
  | テスト | `test/e2e/`(ExTester)、拡張機能のユニットテスト(`settings-controller`、`webview-*`、`cache`、`open-task`、`quick-pick-text`) |
  | 配布 | `.github/workflows/release.yml`、`package` のスクリプト、`.vscodeignore` など `.vsix` を作るためのもの |
  | 依存 | `@types/vscode`、`@vscode/vsce`、`vscode-extension-tester`、拡張機能の E2E だけが使う依存 |
  | package.json | `engines.vscode`、`main`、`activationEvents`、`capabilities`、`contributes`、`categories`、`publisher`、`displayName` |
  | CI | 拡張機能の E2E のジョブ(`xvfb-run`、`.vsix` を作る手順) |
  | 画像 | `media/icon.svg`(拡張機能のアイコン)。`media/icons/` は Web の画面が使うので残す |

- Rationale: docs/技術スタック.md「廃止するもの」のとおり。消したあと、型の検査と、使われない export の確かめで、取り残しを見つける。

## R2 スクリプトの名前

- Decision: `test:e2e` を Playwright に、`build` をサーバーと画面のビルドにする。`test:e2e:web` は `test:e2e` に名前を変え、
  CI と CONTRIBUTING を合わせる。
- Rationale: docs/品質.md の品質ゲートの表は、すでに `pnpm run build`(サーバーと、画面の成果物)と `pnpm run test:e2e`(Playwright)と書いている。
  拡張機能をやめると、`:web` で区別する理由がなくなる。

## R3 移す E2E

- Decision: `match-assignees` の3つのシナリオを、`test/e2e-web/match-assignees/` に Playwright で書き直す。
  設定は API(`PUT /api/settings` の `members`)で入れ、
  課題は偽のサーバーと Backlog の CSV で作る。
- Rationale: 製品の記述のシナリオのうち、Web の E2E がないのはこの3つだけ(docs の id と `test/e2e-web/` の名前を突き合わせて確かめた)。

## R6 担当者の名寄せを見る

- Decision: `GET /api/assignees` を足し、`src/core/assignee.ts` の `buildAssigneeIndex` と `listPeople` で、全案件の控えの課題と対応表の人から一覧を作る。
  画面は、設定の画面の「担当者の対応表」のタブに、「いまの名寄せ」として読むだけの一覧を置く。
- Rationale: docs/画面構成.md は経路と一覧の決まり(人ごとに元の表記とサービス、自動の組の印、0件の文、文字として入れる)を決めているが、
  画面のどこに置くかは書いていない。対応表を直す場所の隣に置けば、自動でまとめた組を見てから、対応表で直せる。
  いまは拡張機能のコマンド(`taskMultiTracker.showAssignees`)にしかない。
- Alternatives considered: 課題の画面の上の帯に置く → 上の帯は案件ごとの操作で、名寄せは全案件で共通。却下。

## R4 使う人の移行

- Decision: 移す道具は作らない(clarify Q1)。README に、Web アプリで案件、トークンの割り当て、担当者の対応表を入れ直し、全部の案件を取り直す手順を書く。
  拡張機能を消す手順(`code --uninstall-extension`)も書く。
- Rationale: 設定は画面から入れ直せる量で、控えは取り直せば元に戻る(docs/データ構造.md)。

## R5 Release

- Decision: 消す Release はない(clarify Q2。`gh release list` が0件、タグも0件)。`release` ワークフローと、README の `.vsix` の取り方を消す。

## 未解決

なし。
