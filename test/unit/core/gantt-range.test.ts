import { describe, expect, it } from "vitest";
import { ganttLayoutIn } from "../../../src/core/gantt";

const range = { start: "2026-12-01", end: "2026-12-10" };

describe("ganttLayoutIn(横軸は日付の範囲)", () => {
  it("範囲の中の棒は、範囲の日数を100%として置く", () => {
    const layout = ganttLayoutIn([{ start: "2026-12-01", due: "2026-12-05" }], range);
    expect(layout.from).toBe("2026-12-01");
    expect(layout.to).toBe("2026-12-10");
    expect(layout.rows).toEqual([{ kind: "bar", left: 0, width: 50 }]);
  });

  it("はみ出す棒は端で切り、範囲の外だけの棒と日付のないものは none", () => {
    const layout = ganttLayoutIn(
      [
        { start: "2026-11-20", due: "2026-12-02" },
        { start: "2026-12-09", due: "2026-12-30" },
        { start: "2026-11-01", due: "2026-11-05" },
        { start: null, due: null },
      ],
      range,
    );
    expect(layout.rows).toEqual([
      { kind: "bar", left: 0, width: 20 },
      { kind: "bar", left: 80, width: 20 },
      { kind: "none" },
      { kind: "none" },
    ]);
  });

  it("期限だけの課題は due-only、開始が期限より後なら期限の1日", () => {
    const layout = ganttLayoutIn(
      [
        { start: null, due: "2026-12-03" },
        { start: "2026-12-08", due: "2026-12-04" },
      ],
      range,
    );
    expect(layout.rows).toEqual([
      { kind: "due-only", left: 20, width: 10 },
      { kind: "bar", left: 30, width: 10 },
    ]);
  });

  it("使えない範囲なら、全部 none", () => {
    expect(
      ganttLayoutIn([{ start: "2026-12-01", due: "2026-12-02" }], {
        start: "2026-12-05",
        end: "2026-12-01",
      }),
    ).toEqual({
      from: null,
      to: null,
      rows: [{ kind: "none" }],
    });
  });
});
