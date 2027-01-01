// CSV の一括取り込みの、純粋な決まり(docs/機能-CSVの一括取り込み.md、docs/データ構造.md「CSV の一括取り込み」)。
// ファイルも DB も読まない。CSV の中身は、ここでは扱わない(名前、大きさ、プロジェクトキーだけ)。

/** 1回に渡せる CSV の数、1個の大きさ、合計の大きさ */
export const MAX_FILES = 50;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
/** 本文の上限。100 MB に、部品の区切りと更新時刻の分を足した値 */
export const MAX_BODY_BYTES = 101 * 1024 * 1024;
/** 選択待ちを預かる時間。最後の操作からの長さ(ミリ秒) */
export const WAITING_TTL_MS = 30 * 60 * 1000;
/** ファイルの名前の長さの上限 */
export const MAX_NAME_LENGTH = 256;

export type FileState =
  | "queued"
  | "reading"
  | "waiting"
  | "imported"
  | "failed"
  | "ignored"
  | "superseded"
  | "older"
  | "expired";

export type FailureReason =
  "unreadable" | "bad-format" | "too-large" | "too-many-rows" | "no-key" | "write-failed";

export type UploadErrorCode = "not-csv" | "too-large" | "too-many" | "bad-modified";

const isControl = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
};

/** 名前だけにする。`/` と `\` より前を捨て、制御文字を取り除き、256文字で切る。名前はファイルの場所として使わない */
export function cleanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).at(-1) ?? "";
  return Array.from(base)
    .filter((char) => !isControl(char))
    .slice(0, MAX_NAME_LENGTH)
    .join("");
}

export function isCsvName(name: string): boolean {
  return name.toLowerCase().endsWith(".csv");
}

/** `File.lastModified` の文字列(ミリ秒の整数)。整数でなければ null */
export function parseModified(raw: string | null | undefined): number | null {
  if (raw === undefined || raw === null || !/^[0-9]{1,16}$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/** `fetched_at` にする時刻。値がない、または未来のときは、取り込んだ時刻 */
export function fetchedAtOf(modified: number | null, now: Date): string {
  if (modified === null || modified > now.getTime()) return now.toISOString();
  return new Date(modified).toISOString();
}

export interface UploadPart {
  name: string;
  size: number;
  /** 文字列のまま。読めなければ null */
  modified: number | null;
}

export interface UploadError {
  index: number;
  code: UploadErrorCode;
}

/** 渡す前の検査。始める前に断るもの。名前と中身は結果に入れない */
export function checkUpload(parts: readonly UploadPart[]): UploadError[] {
  const errors: UploadError[] = [];
  let total = 0;
  parts.forEach((part, index) => {
    if (!isCsvName(part.name)) errors.push({ index, code: "not-csv" });
    else if (part.size > MAX_FILE_BYTES) errors.push({ index, code: "too-large" });
    else if (part.modified === null) errors.push({ index, code: "bad-modified" });
    total += part.size;
    if (index >= MAX_FILES || total > MAX_TOTAL_BYTES) {
      if (!errors.some((e) => e.index === index && e.code === "too-many")) {
        errors.push({ index, code: "too-many" });
      }
    }
  });
  return errors;
}

/** 渡す前の検査(画面)。合わないものと理由。合うものは `accepted` に残る */
export function filterPicked<T extends { name: string; size: number }>(
  existing: readonly T[],
  picked: readonly T[],
): { accepted: T[]; rejected: { name: string; code: Exclude<UploadErrorCode, "bad-modified"> }[] } {
  const accepted: T[] = [...existing];
  const rejected: { name: string; code: Exclude<UploadErrorCode, "bad-modified"> }[] = [];
  let total = accepted.reduce((sum, file) => sum + file.size, 0);
  for (const file of picked) {
    if (!isCsvName(file.name)) rejected.push({ name: file.name, code: "not-csv" });
    else if (file.size > MAX_FILE_BYTES) rejected.push({ name: file.name, code: "too-large" });
    else if (accepted.length >= MAX_FILES || total + file.size > MAX_TOTAL_BYTES) {
      rejected.push({ name: file.name, code: "too-many" });
    } else {
      accepted.push(file);
      total += file.size;
    }
  }
  return { accepted, rejected };
}

export interface ImportSource {
  /** 控えの単位のキー */
  cacheKey: string;
  projectName: string;
  /** ポートを含むホスト */
  host: string;
  /** URL のプロジェクトキー */
  projectKey: string;
  /** 取得元の表示名 */
  label: string;
  /** `csv` の場所を書いた取得元か。場所そのものは持たない */
  csvPath: boolean;
}

export interface ImportCandidate {
  /** サーバーが作る値。URL もファイルの場所も含まない */
  id: string;
  cacheKey: string;
  projectNames: string[];
  host: string;
  key: string;
  label: string;
  csvPath: boolean;
}

/** 候補の id。控えの単位のキーから作る。同じ控えは、設定を読み直しても同じ id になる */
export function candidateId(cacheKey: string): string {
  // 53 ビットの非暗号の要約(cyrb53)。選ぶ値を、設定を読み直しても同じにするためだけに使う
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < cacheKey.length; i += 1) {
    const code = cacheKey.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

/** 設定の Backlog の取得元から、プロジェクトキーの同じ(大文字と小文字は区別しない)ものを、控えの単位ごとに1つにして返す */
export function pickImportCandidates(
  sources: readonly ImportSource[],
  key: string,
): ImportCandidate[] {
  const wanted = key.toUpperCase();
  const byCache = new Map<string, ImportCandidate>();
  for (const source of sources) {
    if (source.projectKey.toUpperCase() !== wanted) continue;
    const found = byCache.get(source.cacheKey);
    if (found === undefined) {
      byCache.set(source.cacheKey, {
        id: candidateId(source.cacheKey),
        cacheKey: source.cacheKey,
        projectNames: [source.projectName],
        host: source.host,
        key: wanted,
        label: source.label,
        csvPath: source.csvPath,
      });
    } else if (!found.projectNames.includes(source.projectName)) {
      found.projectNames.push(source.projectName);
    }
  }
  return [...byCache.values()];
}

/** 振り分けの判断に使う、CSV 1つ分の情報 */
export interface PlanFile {
  index: number;
  name: string;
  /** ミリ秒。更新時刻 */
  modified: number;
  /** 取り込み先。決まっていなければ null(選択待ち、または取り込まない) */
  target: string | null;
}

export type PlanState = "import" | "superseded" | "older";

export interface PlanEntry {
  index: number;
  state: PlanState;
}

/** 新しい順(同じ時刻なら名前の順で先)に並べるための比べ方。負なら a を先に使う */
function newerFirst(a: PlanFile, b: PlanFile): number {
  if (a.modified !== b.modified) return b.modified - a.modified;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  return a.index - b.index;
}

/**
 * 取り込み先が決まった CSV を、書く、使わない、古い、に分ける。
 * 同じ取り込み先に向く CSV は、新しい1つだけを書く。書く CSV の更新時刻が、取り込み先の最後に取った時刻より前なら、古い。
 * `fetchedAt` は、取り込み先ごとの最後に取った時刻(ミリ秒)。なければ省く
 */
export function planImport(
  files: readonly PlanFile[],
  fetchedAt: ReadonlyMap<string, number>,
): PlanEntry[] {
  const groups = new Map<string, PlanFile[]>();
  for (const file of files) {
    if (file.target === null) continue;
    groups.set(file.target, [...(groups.get(file.target) ?? []), file]);
  }
  const entries: PlanEntry[] = [];
  for (const [target, group] of groups) {
    const [newest, ...rest] = [...group].sort(newerFirst);
    if (newest === undefined) continue;
    const last = fetchedAt.get(target);
    const older = last !== undefined && newest.modified < last;
    entries.push({ index: newest.index, state: older ? "older" : "import" });
    for (const file of rest) entries.push({ index: file.index, state: "superseded" });
  }
  return entries.sort((a, b) => a.index - b.index);
}
