// 日付の範囲の操作(docs/画面構成.md「日付の範囲」)。左から、今日、前へ、始まりの日、終わりの日、次へ。
import type { DateRange as Range } from "../../core/date-range";
import { isValidRange, shiftRange } from "../../core/date-range";

export interface DateRangeProps {
  range: Range;
  /** 「今日」で戻す既定の範囲 */
  initial: Range;
  onChange: (range: Range) => void;
}

export function DateRange({ range, initial, onChange }: DateRangeProps) {
  // 始まりを終わりより後にする値は受け付けない。入力欄は前の値に戻る
  const change = (input: HTMLInputElement, next: Range, previous: string) => {
    if (isValidRange(next)) {
      onChange(next);
      return;
    }
    // 状態は変わらないので描き直されない。入力欄の文字だけを、前の値へ戻す
    input.value = previous;
  };
  return (
    <fieldset class="date-range">
      <legend>日付の範囲</legend>
      {/* 見るのは多くが今日からあとの予定なので、いちばんよく使う「今日」を一番左に置く */}
      <button
        type="button"
        onClick={() => {
          onChange(initial);
        }}
      >
        今日
      </button>
      <button
        type="button"
        onClick={() => {
          onChange(shiftRange(range, -1));
        }}
      >
        前へ
      </button>
      <label>
        始まり
        <input
          type="date"
          value={range.start}
          max={range.end}
          onChange={(event) => {
            change(
              event.currentTarget,
              { ...range, start: event.currentTarget.value },
              range.start,
            );
          }}
        />
      </label>
      <label>
        終わり
        <input
          type="date"
          value={range.end}
          min={range.start}
          onChange={(event) => {
            change(event.currentTarget, { ...range, end: event.currentTarget.value }, range.end);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          onChange(shiftRange(range, 1));
        }}
      >
        次へ
      </button>
    </fieldset>
  );
}
