# Analyze: バーンダウン進捗の横棒表示

**Date**: 2026-12-28

## 結果

Critical と High の指摘はない。FR-001〜FR-013 と SC-001〜SC-007 は、tasks.md の T003〜T026 で受けている。
製品の記述は設計ブランチに分離され、feature ブランチでは変更していない。

## 指摘と解決

| 重要度 | 指摘 | 解決 |
| --- | --- | --- |
| Medium | 期間が決まらない分類で、横棒を消すのか、理想値だけ消すのかが曖昧だった | spec Q13 と docs/画面構成.md で、課題0件は横棒を出さず、それ以外は横棒を残して理想を「算出不可」、計画・実績と理由を出すと決めた。T003、T013、T017 でテストする |
| Medium | `BoardPage` の `tasks` は日付範囲で絞られるため、そのまま横棒へ渡すと日付範囲を動かしただけで全体値が変わる | research R2、spec FR-001、plan で日付範囲前の `shown` を横棒とチャートへ渡し、ガント表示だけ `tasks` を使うと固定した。T008、T011、T018 で確認する |
| Medium | イナズマ線の UI だけを消すと、`src/core`、CSS、unit、property、E2E に古い契約が残る | spec FR-011 と tasks T020〜T022 で利用箇所を確認してから専用コード・テスト・CSSを撤去し、今日の縦線と日付見出しは残す |
| Low | 旧シナリオ ID が docs と E2E に残ると、削除した製品の振る舞いを再び要求する | design/progress-gauge で旧シナリオを削除し、新 ID を追加した。feature 側は T009、T021 で E2E を置き換える |
| Low | 分類別の課題を合計すると全体と一致しないため、利用者が計算ミスと受け取る可能性がある | spec と設計 PR に重複計上の理由を明記し、複数所属のテストを T005、T013 へ入れた |

## Gate

設計ブランチの製品記述変更は、次の worktree の `a025a19` にある。

`/Users/satoshi/Documents/1_repositories/task-multi-tracker/.worktrees/design-progress-gauge`
設計 PR の承認・マージが未完了のため、implement は開始しない。
