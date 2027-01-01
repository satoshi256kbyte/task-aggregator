// 作り物の Backlog の CSV(バイト列)を作る。テストのたびに作り、ファイルは置かない。実在の名前は入れない。
const HEAD = ["キー", "件名", "詳細", "状態ID", "状態", "担当者", "開始日", "期限日", "更新日"];

export interface CsvRowSpec {
  /** `ABC-12` の形のキー */
  key: string;
  title?: string;
  status?: "未対応" | "完了";
}

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

/** 行の一覧から CSV にする。`キー` の列のほかは、決まった値にする */
export function csvBytes(rows: readonly CsvRowSpec[], options: { crlf?: boolean } = {}): Buffer {
  const lines = [HEAD.map(quote).join(",")];
  for (const row of rows) {
    const done = row.status === "完了";
    lines.push(
      [
        row.key,
        row.title ?? `題名 ${row.key}`,
        "",
        done ? "4" : "1",
        row.status ?? "未対応",
        "",
        "",
        "",
        "2026/01/10 09:30",
      ]
        .map(quote)
        .join(","),
    );
  }
  return Buffer.from(`${lines.join(options.crlf === true ? "\r\n" : "\n")}\n`, "utf8");
}

/** プロジェクトキーと番号の一覧から CSV にする */
export function csvOfKey(key: string, numbers: readonly number[], title?: string): Buffer {
  return csvBytes(
    numbers.map((n) => ({
      key: `${key}-${String(n)}`,
      ...(title === undefined ? {} : { title: `${title} ${String(n)}` }),
    })),
  );
}
