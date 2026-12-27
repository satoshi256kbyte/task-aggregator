# Data Model: ガントチャートの日付見出しと休みの日

## GanttCalendarDay

ガントの1列に対応する日付の分類。`src/core/gantt-calendar.ts` が純粋な関数で作る。

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `date` | `string` | `YYYY-MM-DD` の実在する日付 |
| `year` | `number` | 年の段で使う西暦 |
| `month` | `number` | 月の段で使う1〜12 |
| `day` | `number` | 日の段で使う1〜31 |
| `weekday` | `0〜6` | 日曜日を0とする曜日番号 |
| `weekdayLabel` | `string` | 日本語の曜日名 |
| `holidayName` | `string \| null` | 同梱表にある祝日・休日の名前。なければ `null` |
| `isWeekend` | `boolean` | 土曜日または日曜日か |
| `isHoliday` | `boolean` | `holidayName` があるか |
| `isToday` | `boolean` | 渡された `today` と `date` が同じか |
| `kind` | `"weekday" \| "weekend" \| "holiday" \| "holiday-weekend"` | 表示用の分類 |
| `accessibleLabel` | `string` | 曜日、祝日名、今日を含む見出しの説明 |

## GanttCalendar

日付範囲と、その範囲内の日の列および年月のまとまり。

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `from` | `string` | 範囲の始まり |
| `to` | `string` | 範囲の終わり |
| `days` | `GanttCalendarDay[]` | 範囲内の全日を順に持つ |
| `months` | `GanttCalendarMonth[]` | 連続する年月のまとまり |

## GanttCalendarMonth

年月の上段の1まとまり。

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `year` | `number` | 年 |
| `month` | `number` | 月 |
| `label` | `string` | `YYYY年M月` の表示文字列 |
| `startIndex` | `number` | `days` の始まりの添字 |
| `dayCount` | `number` | その月に含まれる日数 |

## 境界と不変条件

- `days` は `from` から `to` までの全日を1回ずつ、昇順で持つ。
- `months` の範囲は `days` を隙間なく覆い、月をまたぐ箇所で分割される。
- 日付の分類は、`today` と祝日表を引数で受け取り、現在時刻や通信を読まない。
- 同じ日付と同じ祝日表からは、同じ結果になる。
- 祝日表にない年の日は `holidayName: null` になり、土日の分類だけが有効になる。
- 祝日名など外から来る文字列は、HTML として解釈せず属性値として扱う。
