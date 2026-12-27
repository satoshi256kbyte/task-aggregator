# Research: ガントチャートの日付見出しと休みの日

## R1 祝日のデータとライセンス

採用候補の `@holiday-jp/holiday_jp` 2.5.2 を npm と公開リポジトリで確認した。

| 項目 | 結果 |
| --- | --- |
| ライセンス | npm の `license` は `MIT`。配布物の `LICENSE` に MIT License 本文と著作権表示がある |
| データ範囲 | パッケージには1970年から2050年までの年別データが含まれる |
| 公開日 | 2026-09-24。リポジトリの minimumReleaseAge の運用に抵触しない |
| 通信 | パッケージ内の年別データを import でき、実行時の外部取得を必要としない |
| 公式の照合先 | 内閣府「国民の祝日について」の公式ページと CSV。2026年・2027年の祝日を照合できる |

内閣府 CSV は公式の出典として確認したが、再配布条件をこの作業時点で明確に確認できなかった。
MIT License と配布物の著作権表示を同梱できるパッケージを採用する。
実装 PR では依存を `package.json` と lockfile に固定し、ライセンス表示の扱いを確認する。

参照:

- [内閣府「国民の祝日について」](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html)
- [内閣府の祝日 CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv)
- [@holiday-jp/holiday_jp の npm 情報](https://www.npmjs.com/package/@holiday-jp/holiday_jp)
- [holiday_jp-js の MIT License](https://github.com/holiday-jp/holiday_jp-js/blob/main/LICENSE)

## R2 横軸の列とガントの位置

`src/core/gantt.ts` の `ganttLayoutIn` は、範囲の両端を含む日数を分母にして、各棒の左端と幅を計算している。
日付見出しも同じ範囲を日ごとの列に分解し、列幅を `100 / 日数` とする。
画面では日付見出しとタスク本体のラベル列を同じCSSグリッドに置き、日付部分だけを同じ `grid-template-columns` で共有する。

- 日付の純粋な計算は `src/core/gantt-calendar.ts` に置く。
- 画面の列データは `GanttView.tsx` が `ganttLayoutIn` の結果と同じ範囲へ渡す。
- 既存のイナズマ線の座標計算は変更しない。

## R3 休みの日の分類

日付ごとに、`weekday`、`holidayName`、`isWeekend`、`isToday` を返す。
祝日名がある日は休日として扱い、祝日名がない土日は曜日名を理由として扱う。
祝日名と曜日の両方がある日は、読み上げの説明に両方を含める。
同梱表にない年は休日名がなく、土日判定だけが有効になる。

## R4 アクセシビリティと色

色だけに頼らず、各日の見出しへ `title` と `aria-label` を設定する。
今日の印には文字か属性で「今日」を含める。
本体の背景列にも同じ休日種別を反映し、明るいテーマと暗いテーマで別の CSS 変数を使う。
コントラストの計算は既存の `src/core/contrast.ts` のテスト方針に合わせ、実装 PR で色を決めてテストする。

## R5 依存追加の扱い

新しい依存の追加は設計 PR では行わず、実装 PR で `@holiday-jp/holiday_jp@2.5.2` を固定して lockfile を更新する。
公開から minimumReleaseAge を満たすため、`pnpm-workspace.yaml` の除外は追加しない。

## 採用しなかった案

- 内閣府 CSV を実行時に取得する案は、画面を開いたときの外部通信を増やすため採用しない。
- 内閣府 CSV を直接リポジトリへ同梱する案は、再配布条件を明確に確認できなかったため採用しない。
- 現行イナズマ線の遅れを営業日へ変更する案は、Issue #109 の将来ゲージと二重実装になるため採用しない。
- 日の見出しを週単位に間引く案は、棒の位置と列を一致させる要件を弱めるため採用しない。
