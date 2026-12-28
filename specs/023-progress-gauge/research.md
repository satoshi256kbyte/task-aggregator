# Research: バーンダウン進捗の横棒表示

## R1: 既存バーンダウンの計算を再利用する

- Decision: `src/core/burndown.ts` の期間決定、完了日推定、理想線、3,660日の上限を正本として再利用する。
- Evidence: `computeBurndown` は `kind === "issue"` だけを数え、開始日・期限・`closedAt`・`updatedAt` から期間と日別の残りを計算している。
  `BurndownView` は `shown` を渡し、日付範囲を使っていない。
- Rationale: 新しい計算を別に作ると、チャートと横棒で件数や期間が食い違うため。
- Alternatives considered: 画面内で3つの値を個別に計算する案は、期間・完了日推定・上限の重複実装になるため採用しない。

## R2: 横棒へ渡す課題の集まり

- Decision: `BoardPage` でサービスと検索キーワードを適用した `shown` を、横棒とバーンダウンの入力に使う。ガントの表示用 `tasks` はこれまでどおり日付範囲を適用したものを使う。
- Evidence: `BoardPage.tsx` は `pullScope`、`shown`、`tasks` をこの順で作り、バーンダウンには `shown` を渡している。
- Rationale: 日付範囲はガントと一覧の表示範囲であり、バーンダウンと横棒の対象期間を変えない既存契約を保つ。
- Alternatives considered: `tasks` を横棒へ渡す案は、日付範囲を動かすだけで全体の進み具合が変わるため採用しない。

## R3: 理想・計画・実績の定義

- Decision: 3つとも「今日時点で残っている課題数」の同じ尺度で表す。
  - 理想: 対象期間の理想線を今日の位置で読む。今日が期間の前なら始まりの値、後なら0。
  - 計画: 期限が今日以前の課題を完了したとみなした残り。期限がない課題は残す。
  - 実績: 現在の完了状態で、今日までに完了した課題を除いた残り。`closedAt` がない完了課題は既存どおり `updatedAt` の日付を使う。
- Rationale: 予定の期限、現在の完了状態、期間からの理想線を同じ単位で比較できる。
- Alternatives considered: 完了割合や日数を混ぜる案は3つの印を同じ目盛りで比較できないため採用しない。

## R4: 目盛りの方向とアクセシビリティ

- Decision: 左端0件、右端総件数。値が小さいほど進捗が良い。各印は形と「理想 n件」「計画 n件」「実績 n件」の文字を持つ。
- Rationale: 残り件数を直接読み取れる。色覚や白黒印刷に依存しない。
- Implementation constraint: CSP が有効なので、位置と幅の動的値は Preact の object style で指定する。string style 属性、`attr()`、HTML に解釈させる名前の挿入は使わない。

## R5: 複数の担当者・マイルストーン

- Decision: 1課題が複数の値を持つ場合、該当する各グループに1件ずつ入れる。担当者もマイルストーンもない課題は全体にだけ入れる。
- Rationale: 担当者別・マイルストーン別の各範囲の件数を実態どおりに出す。1件を分割すると整数の件数として読みづらい。
- Consequence: 分類別の値を合計しても全体の値と一致しないことがある。画面に注記を出す必要はないが、仕様とテストで固定する。

## R6: 期間と営業日の扱い

- Decision: 全体と各分類で、それぞれの課題から既存のバーンダウン期間を作る。理想線と理想値はカレンダー日で計算する。営業日による遅れ日数は今回作らない。
- Rationale: 分類に無関係な課題で期間が伸びるのを防ぐ。イナズマ線と「遅れ n 日」を削除するため、営業日遅れの値を表示する場所がない。
- Alternatives considered: すべての分類を全体期間へ揃える案は、少数の分類の予定を不必要に長くする。営業日計算を追加する案は今回の表示契約にないため採用しない。

## R7: 分類の並び

- Decision: バーンダウン画面の下に、マイルストーン別、担当者別の順で、各名前の辞書順に出す。
- Rationale: 並びが値の変動で動かず、目的の名前を探しやすい。
- Alternatives considered: 実績と計画の差が大きい順は、毎日並びが変わり、複数の分類軸をまたぐ比較が難しいため採用しない。

## R8: ダイアログ

- Decision: 横棒をボタンにし、クリックで `role="dialog"`、`aria-modal="true"` の画面内ダイアログを開く。チャート、期間、3つの値を表示する。
- Focus behavior: `RefetchDialog` と同じく、開いた直後に閉じる操作へフォーカスし、Escape と閉じる操作で閉じる。Tab と Shift+Tab はダイアログ内で循環し、閉じたら起点のボタンへ戻す。
- Rationale: 既存のダイアログの挙動を再利用し、キーボード利用者がページの位置を失わないようにする。
- Alternatives considered: 横棒の下に吹き出しを開く案は、表示領域とフォーカスの境界を個別に設計する必要があり、画面が狭いとチャートが欠けるため採用しない。

## R9: イナズマ線の削除範囲

- Decision: `GanttView` のイナズマ線、遅れ文字、スイッチを削除し、`src/core/lightning.ts` と対応テストを削除する。ガントの日付見出しと今日の縦線は残す。
- Evidence: 現在の `GanttView.tsx` は `lightning` を使い、`showLine` と `onShowLineChange` を受け、行内の遅れ文字と SVG の線を描画している。
  `BoardPage.tsx` は `showLine` state を保持している。関連する unit、property、E2E は既存のシナリオ ID に紐づいている。
- Rationale: 利用者が読みづらいとした情報を削除し、日付照合に必要な今日の縦線は残す。

## R10: 製品の記述へのフィードバック

- Decision: `design/progress-gauge` の設計 PR で、製品の記述3ファイルと画面構成を変更する。feature ブランチでは変更しない。
- Proposed commit: `a025a19`。人の push と承認を待つ。
- Changed documents: `docs/機能-見せ方の切り替え.md`、`docs/製品の画面.md`、`docs/画面構成.md`。
- Existing scenario: `switch-task-view/see-delays-with-lightning-line` を削除し、`switch-task-view/see-progress-gauges` を追加する。
