import { describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  candidateId,
  checkUpload,
  cleanFileName,
  fetchedAtOf,
  filterPicked,
  isCsvName,
  parseModified,
  pickImportCandidates,
  planImport,
} from "../../../src/core/csv-import";
import type { ImportSource, PlanFile } from "../../../src/core/csv-import";
import {
  detectProjectKey,
  keyColumnOf,
  readCsvTable,
  tableToTasks,
} from "../../../src/core/backlog-csv";
import { csvBytes } from "../../helpers/backlog-csv";
import { decodeCsv } from "../../../src/core/backlog-csv";

describe("cleanFileName", () => {
  it("/ と \\ より前を捨て、制御文字を取り除き、256文字で切る", () => {
    expect(cleanFileName("a/b\\c.csv")).toBe("c.csv");
    expect(cleanFileName("..\\..\\x/y.csv")).toBe("y.csv");
    expect(cleanFileName("a\u0000b\u001f\u007f.csv")).toBe("ab.csv");
    expect(Array.from(cleanFileName(`${"あ".repeat(300)}.csv`))).toHaveLength(256);
    expect(cleanFileName("dir/")).toBe("");
  });
});

describe("isCsvName", () => {
  it("末尾が .csv(大文字小文字は問わない)のものだけ", () => {
    expect(isCsvName("a.csv")).toBe(true);
    expect(isCsvName("A.CSV")).toBe(true);
    expect(isCsvName("a.csv.txt")).toBe(false);
    expect(isCsvName("csv")).toBe(false);
  });
});

describe("parseModified と fetchedAtOf", () => {
  it("整数の文字列だけを読む", () => {
    expect(parseModified("1767225600000")).toBe(1767225600000);
    expect(parseModified("0")).toBe(0);
    expect(parseModified("-1")).toBeNull();
    expect(parseModified("1.5")).toBeNull();
    expect(parseModified("")).toBeNull();
    expect(parseModified(null)).toBeNull();
    expect(parseModified(undefined)).toBeNull();
    expect(parseModified("9".repeat(16))).toBeNull();
  });

  it("値がない、または未来のときは、取り込んだ時刻にする", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(fetchedAtOf(Date.parse("2026-01-01T00:00:00Z"), now)).toBe("2026-01-01T00:00:00.000Z");
    expect(fetchedAtOf(null, now)).toBe(now.toISOString());
    expect(fetchedAtOf(now.getTime() + 1, now)).toBe(now.toISOString());
    expect(fetchedAtOf(now.getTime(), now)).toBe(now.toISOString());
  });
});

describe("checkUpload", () => {
  const ok = { name: "a.csv", size: 10, modified: 1 };
  it("合うものは空", () => {
    expect(checkUpload([ok])).toEqual([]);
  });
  it("CSV でない、大きすぎる、更新時刻がない", () => {
    expect(
      checkUpload([
        { ...ok, name: "a.txt" },
        { ...ok, size: MAX_FILE_BYTES + 1 },
        { ...ok, size: MAX_FILE_BYTES },
        { ...ok, modified: null },
      ]),
    ).toEqual([
      { index: 0, code: "not-csv" },
      { index: 1, code: "too-large" },
      { index: 3, code: "bad-modified" },
    ]);
  });
  it("50個を超えたものと、合計 100 MB を超えたものは too-many", () => {
    const many = Array.from({ length: MAX_FILES + 1 }, () => ok);
    expect(checkUpload(many)).toEqual([{ index: MAX_FILES, code: "too-many" }]);
    const big = { ...ok, size: MAX_FILE_BYTES };
    const total = Array.from({ length: MAX_TOTAL_BYTES / MAX_FILE_BYTES + 1 }, () => big);
    expect(checkUpload(total)).toEqual([{ index: 10, code: "too-many" }]);
    expect(checkUpload(total.slice(0, 10))).toEqual([]);
  });
  it("too-many は1つの番号に1回だけ", () => {
    const list = Array.from({ length: MAX_FILES + 1 }, () => ({
      name: "a.csv",
      size: MAX_FILE_BYTES,
      modified: 1,
    }));
    const errors = checkUpload(list).filter((e) => e.code === "too-many");
    expect(new Set(errors.map((e) => e.index)).size).toBe(errors.length);
  });
});

describe("filterPicked", () => {
  const file = (name: string, size = 10) => ({ name, size });
  it("合うものは残し、合わないものは名前と理由を返す", () => {
    const result = filterPicked(
      [file("a.csv")],
      [file("b.csv"), file("c.txt"), file("d.csv", MAX_FILE_BYTES + 1)],
    );
    expect(result.accepted.map((f) => f.name)).toEqual(["a.csv", "b.csv"]);
    expect(result.rejected).toEqual([
      { name: "c.txt", code: "not-csv" },
      { name: "d.csv", code: "too-large" },
    ]);
  });
  it("50個と合計 100 MB を超えるものは too-many", () => {
    const existing = Array.from({ length: MAX_FILES }, (_, i) => file(`${String(i)}.csv`));
    expect(filterPicked(existing, [file("x.csv")]).rejected).toEqual([
      { name: "x.csv", code: "too-many" },
    ]);
    const big = Array.from({ length: 10 }, (_, i) => file(`${String(i)}.csv`, MAX_FILE_BYTES));
    expect(filterPicked(big, [file("x.csv", 1)]).rejected).toEqual([
      { name: "x.csv", code: "too-many" },
    ]);
    expect(filterPicked(big.slice(0, 9), [file("x.csv", MAX_FILE_BYTES)]).rejected).toEqual([]);
  });
});

describe("detectProjectKey", () => {
  it("一番多いプロジェクトキーを返す", () => {
    expect(detectProjectKey(["ABC-1", "XYZ-1", "ABC-2"])).toBe("ABC");
  });
  it("同数なら辞書順で先。形の違う値は数えない", () => {
    expect(detectProjectKey(["XYZ-1", "ABC-1"])).toBe("ABC");
    expect(detectProjectKey(["ABC-1", "XYZ-1"])).toBe("ABC");
    expect(detectProjectKey(["abc-1", "", "ABC", "ABC-x", "ABC-1-2", "Q_1-3"])).toBe("Q_1");
  });
  it("取れないときは null", () => {
    expect(detectProjectKey([])).toBeNull();
    expect(detectProjectKey(["abc-1", "-1"])).toBeNull();
  });
});

describe("表の読み取り", () => {
  it("形が違う、行が多い、正しい", () => {
    expect(readCsvTable("a,b\n1,2\n")).toBe("shape");
    expect(readCsvTable('"x\n')).toBe("shape");
    const many = csvBytes(
      Array.from({ length: 10_001 }, (_, i) => ({ key: `ABC-${String(i + 1)}` })),
    );
    expect(readCsvTable(decodeCsv(many))).toBe("tooManyRows");
    const table = readCsvTable(decodeCsv(csvBytes([{ key: "ABC-1" }, { key: "XYZ-2" }])));
    expect(table).not.toBe("shape");
    expect(table).not.toBe("tooManyRows");
    if (typeof table === "string") return;
    expect(keyColumnOf(table)).toEqual(["ABC-1", "XYZ-2"]);
    expect(keyColumnOf({ header: ["a"], rows: [["1"]] })).toEqual([]);
    expect(keyColumnOf({ header: ["キー"], rows: [[]] })).toEqual([""]);
  });

  it("同じ表から、ホスト名ごとの課題を作る。使える行がなければ shape", () => {
    const table = readCsvTable(decodeCsv(csvBytes([{ key: "ABC-1" }, { key: "XYZ-2" }])));
    if (typeof table === "string") throw new Error("table");
    const one = tableToTasks(table, { host: "one.example", projectKey: "ABC" });
    const two = tableToTasks(table, { host: "two.example", projectKey: "ABC" });
    expect(one).toMatchObject({ skipped: 1 });
    if (typeof one === "string" || typeof two === "string") throw new Error("tasks");
    expect(one.tasks[0]?.id).toBe("backlog:one.example/ABC-1");
    expect(two.tasks[0]?.id).toBe("backlog:two.example/ABC-1");
    expect(tableToTasks(table, { host: "h", projectKey: "QQQ" })).toBe("shape");
    expect(
      tableToTasks({ header: table.header, rows: [] }, { host: "h", projectKey: "A" }),
    ).toEqual({
      tasks: [],
      skipped: 0,
    });
  });
});

const source = (over: Partial<ImportSource>): ImportSource => ({
  cacheKey: "backlog:a.example/projects/ABC",
  projectName: "案件1",
  host: "a.example",
  projectKey: "ABC",
  label: "ABC",
  csvPath: false,
  ...over,
});

describe("pickImportCandidates", () => {
  it("プロジェクトキーが同じ(大文字と小文字は区別しない)取得元を、控えの単位ごとに1つにする", () => {
    const result = pickImportCandidates(
      [
        source({}),
        source({ projectName: "案件2" }),
        source({ projectName: "案件1" }),
        source({
          cacheKey: "backlog:b.example/projects/abc",
          host: "b.example",
          projectKey: "abc",
        }),
        source({ cacheKey: "backlog:c.example/projects/XYZ", projectKey: "XYZ" }),
      ],
      "abc",
    );
    expect(result.map((c) => [c.cacheKey, c.projectNames, c.host, c.key])).toEqual([
      ["backlog:a.example/projects/ABC", ["案件1", "案件2"], "a.example", "ABC"],
      ["backlog:b.example/projects/abc", ["案件1"], "b.example", "ABC"],
    ]);
    expect(pickImportCandidates([source({})], "NONE")).toEqual([]);
  });

  it("候補の id は、控えの単位から決まり、URL を含まない", () => {
    const [candidate] = pickImportCandidates([source({ csvPath: true })], "ABC");
    expect(candidate?.id).toBe(candidateId("backlog:a.example/projects/ABC"));
    expect(candidate?.id).toMatch(/^[0-9a-f]{14}$/);
    expect(candidate?.csvPath).toBe(true);
    expect(candidateId("a")).not.toBe(candidateId("b"));
  });
});

describe("planImport", () => {
  const file = (
    index: number,
    name: string,
    modified: number,
    target: string | null,
  ): PlanFile => ({
    index,
    name,
    modified,
    target,
  });

  it("同じ取り込み先は、新しい1つだけを使い、ほかは使わない", () => {
    expect(
      planImport([file(0, "a", 1, "T"), file(1, "b", 3, "T"), file(2, "c", 2, "U")], new Map()),
    ).toEqual([
      { index: 0, state: "superseded" },
      { index: 1, state: "import" },
      { index: 2, state: "import" },
    ]);
  });

  it("同じ時刻なら名前の順で先。名前も同じなら番号の順", () => {
    expect(planImport([file(0, "b", 1, "T"), file(1, "a", 1, "T")], new Map())).toEqual([
      { index: 0, state: "superseded" },
      { index: 1, state: "import" },
    ]);
    expect(planImport([file(0, "a", 1, "T"), file(1, "a", 1, "T")], new Map())).toEqual([
      { index: 0, state: "import" },
      { index: 1, state: "superseded" },
    ]);
  });

  it("控えの最後に取った時刻より前のものは、古い。同じ時刻は取り込む", () => {
    const last = new Map([["T", 5]]);
    expect(planImport([file(0, "a", 4, "T")], last)).toEqual([{ index: 0, state: "older" }]);
    expect(planImport([file(0, "a", 5, "T")], last)).toEqual([{ index: 0, state: "import" }]);
    expect(planImport([file(0, "a", 4, "U")], last)).toEqual([{ index: 0, state: "import" }]);
  });

  it("取り込み先のないものは、計画に入れない", () => {
    expect(planImport([file(0, "a", 1, null)], new Map())).toEqual([]);
  });
});
