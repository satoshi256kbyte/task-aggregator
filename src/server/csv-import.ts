// CSV の一括取り込みの進行(docs/全体構成.md「CSV を一括で取り込む」、docs/機能-CSVの一括取り込み.md)。
// 渡された CSV を、裏で1つずつ読み、プロジェクトキーで取得元へ振り分けて、控えを置き換える。Backlog へは通信しない。
// 様子(ファイルごとの状態、選択待ち、結果)はメモリの中だけに持ち、DB には入れない。CSV の中身、名前のほかの値は、ログに出さない。
import { WAITING_TTL_MS, fetchedAtOf, pickImportCandidates, planImport } from "../core/csv-import";
import type { FailureReason, FileState, ImportCandidate, ImportSource } from "../core/csv-import";
import {
  decodeCsv,
  detectProjectKey,
  keyColumnOf,
  readCsvTable,
  tableToTasks,
} from "../core/backlog-csv";
import type { CsvTable } from "../core/backlog-csv";
import type {
  CsvImportDecision,
  CsvImportFile,
  CsvImportState,
  CsvImportSummary,
} from "../core/messages";
import { fetchedAtOfSource } from "../db/cache-read";
import { replaceSourceTasks } from "../db/cache-write";
import type { Db } from "../db/open";
import { loadBoardSettings } from "./board";
import type { Logger } from "./log";
import type { RefreshJob, RefreshWorkResult } from "./refresh-job";

export interface UploadedCsv {
  name: string;
  /** `File.lastModified`(ミリ秒)。整数でなければ検査で断っている */
  modified: number;
  bytes: Uint8Array;
}

interface Entry {
  index: number;
  name: string;
  state: FileState;
  modified: number;
  reason?: FailureReason;
  skippedRows?: number;
  /** 決まった取り込み先。控えの単位のキー */
  targetKey?: string;
  target?: { projectNames: string[]; sourceLabel: string };
  /** CSV のプロジェクトキー */
  projectKey?: string;
  /** 読んだ表。選択待ちと、古いので取り込まなかったもののあいだだけ持つ */
  table?: CsvTable;
  /** 渡された元のバイト列。読むまでの待ちのあいだだけ持つ */
  bytes?: Uint8Array;
}

export interface DecisionIssue {
  path: string;
  code: "shape" | "unknown-index" | "bad-state" | "unknown-target";
}

export type DecideResult =
  | { kind: "ok"; state: CsvImportState }
  | { kind: "busy" }
  | { kind: "invalid"; issues: DecisionIssue[] };

export interface CsvImportDeps {
  db: Db;
  job: RefreshJob;
  logger: Logger;
  now: () => Date;
  /** 選択待ちを預かる時間(ミリ秒)。テストで短くする */
  ttlMs?: number;
}

const FINAL_STATES: ReadonlySet<FileState> = new Set([
  "imported",
  "failed",
  "ignored",
  "superseded",
  "older",
  "expired",
]);

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** 設定の Backlog の取得元を、候補の元にする */
function importSources(db: Db): ImportSource[] {
  const result: ImportSource[] = [];
  for (const project of loadBoardSettings(db).projects) {
    for (const source of project.sources) {
      if (source.service !== "backlog") continue;
      const projectKey = new URL(source.url).pathname.split("/").at(-1) ?? "";
      result.push({
        cacheKey: source.key,
        projectName: project.name,
        host: source.host,
        projectKey,
        label: source.label,
        csvPath: source.csv !== undefined,
      });
    }
  }
  return result;
}

export class CsvImportManager {
  private entries: Entry[] = [];
  private active = false;
  private finishedAt: string | null = null;
  /** この取り込みの中で選ばれた取り込み先。プロジェクトキー(大文字)ごとに、控えの単位のキー */
  private choices = new Map<string, string>();
  private touchedAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: CsvImportDeps) {}

  private get ttl(): number {
    return this.deps.ttlMs ?? WAITING_TTL_MS;
  }

  // --- 読む ---

  summary(): CsvImportSummary {
    this.sweep();
    const { running, done, total, waiting } = this.counts();
    return { running, done, total, waiting };
  }

  state(): CsvImportState {
    this.sweep();
    const sources = importSources(this.deps.db);
    return {
      ...this.counts(),
      generation: this.deps.job.status().generation,
      files: this.entries.map((entry) => this.viewOf(entry, sources)),
      finishedAt: this.finishedAt,
    };
  }

  private counts() {
    return {
      running: this.active,
      done: this.entries.filter((e) => FINAL_STATES.has(e.state)).length,
      total: this.entries.length,
      waiting: this.entries.filter((e) => e.state === "waiting").length,
    };
  }

  private viewOf(entry: Entry, sources: readonly ImportSource[]): CsvImportFile {
    const view: CsvImportFile = { index: entry.index, name: entry.name, state: entry.state };
    if (entry.reason !== undefined) view.reason = entry.reason;
    if (entry.skippedRows !== undefined && entry.skippedRows > 0) {
      view.skippedRows = entry.skippedRows;
    }
    if (entry.target !== undefined) view.target = entry.target;
    if (entry.state === "waiting" && entry.projectKey !== undefined) {
      view.projectKey = entry.projectKey;
      view.candidates = pickImportCandidates(sources, entry.projectKey).map(candidateView);
    }
    if (entry.state === "older" && entry.table !== undefined) view.forceable = true;
    return view;
  }

  // --- 始める ---

  /** いま始められるか。更新などが進んでいる、または選択待ちが残っているときは false */
  canStart(): boolean {
    this.sweep();
    return (
      !this.active &&
      !this.deps.job.status().running &&
      !this.entries.some((e) => e.state === "waiting")
    );
  }

  /** 始めたら true。更新などが進んでいる、または選択待ちが残っているときは false(何も受け取らない) */
  start(files: readonly UploadedCsv[]): boolean {
    this.sweep();
    if (this.active || this.entries.some((e) => e.state === "waiting")) return false;
    const previous = this.snapshot();
    this.entries = files.map((file, index) => ({
      index,
      name: file.name,
      state: "queued" as const,
      modified: file.modified,
      bytes: file.bytes,
    }));
    this.choices = new Map();
    this.finishedAt = null;
    this.active = true;
    const started = this.deps.job.start({
      total: files.length,
      run: (progress) => this.run(progress),
    });
    if (!started) {
      this.restore(previous);
      return false;
    }
    return true;
  }

  private snapshot() {
    return {
      entries: this.entries,
      choices: this.choices,
      finishedAt: this.finishedAt,
    };
  }

  private restore(previous: ReturnType<CsvImportManager["snapshot"]>): void {
    this.entries = previous.entries;
    this.choices = previous.choices;
    this.finishedAt = previous.finishedAt;
    this.active = false;
  }

  private async run(progress: () => void): Promise<RefreshWorkResult> {
    let changed: boolean;
    try {
      const routed: Entry[] = [];
      for (const entry of this.entries) {
        await tick();
        if (this.readOne(entry)) routed.push(entry);
        else if (FINAL_STATES.has(entry.state)) progress();
      }
      await tick();
      changed = this.settle(routed, progress);
    } finally {
      this.active = false;
      this.finishedAt = this.deps.now().toISOString();
      this.touch();
      this.log();
    }
    return { changed, failed: [] };
  }

  /** 読んで、取り込み先を決める。取り込み先が決まったら true。失敗、選択待ちは false(選択待ちは終わっていない) */
  private readOne(entry: Entry): boolean {
    entry.state = "reading";
    const bytes = entry.bytes;
    delete entry.bytes;
    try {
      if (bytes === undefined) return this.fail(entry, "unreadable");
      const table = readCsvTable(decodeCsv(bytes));
      if (table === "shape") return this.fail(entry, "bad-format");
      if (table === "tooManyRows") return this.fail(entry, "too-many-rows");
      const key = detectProjectKey(keyColumnOf(table));
      if (key === null) return this.fail(entry, "no-key");
      entry.projectKey = key;
      entry.table = table;
      const candidates = pickImportCandidates(importSources(this.deps.db), key);
      const only = candidates.length === 1 ? candidates[0] : undefined;
      const remembered = this.choices.get(key);
      const chosen = only ?? candidates.find((c) => c.cacheKey === remembered);
      if (chosen === undefined) {
        entry.state = "waiting";
        return false;
      }
      this.assign(entry, chosen);
      return true;
    } catch {
      return this.fail(entry, "unreadable");
    }
  }

  private assign(entry: Entry, candidate: ImportCandidate): void {
    entry.targetKey = candidate.cacheKey;
    entry.target = { projectNames: candidate.projectNames, sourceLabel: candidate.label };
  }

  private fail(entry: Entry, reason: FailureReason): false {
    entry.state = "failed";
    entry.reason = reason;
    delete entry.table;
    delete entry.bytes;
    return false;
  }

  /**
   * 取り込み先が決まった CSV を、書く、使わない、古い、に分けて、書く。書いた CSV があれば true。
   * 同じ取り込み先に、この取り込みで書いた CSV があるときは、それとも新しさを比べる
   */
  private settle(decided: readonly Entry[], progress: () => void): boolean {
    const fetchedAt = new Map<string, number>();
    const byIndex = new Map(this.entries.map((e) => [e.index, e]));
    const files = decided.map((e) => ({
      index: e.index,
      name: e.name,
      modified: fetchedAtTime(e.modified, this.deps.now()),
      target: e.targetKey ?? null,
    }));
    // すでに書いた CSV も、新しさを比べる相手に入れる(取り込みの中で、選択待ちが解けたとき)
    const earlier = new Set<number>();
    for (const entry of this.entries) {
      if (entry.state === "imported" && entry.targetKey !== undefined && !decided.includes(entry)) {
        earlier.add(entry.index);
        files.push({
          index: entry.index,
          name: entry.name,
          modified: fetchedAtTime(entry.modified, this.deps.now()),
          target: entry.targetKey,
        });
      }
    }
    for (const file of files) {
      if (file.target === null || fetchedAt.has(file.target)) continue;
      const last = fetchedAtOfSource(this.deps.db, file.target);
      if (last !== undefined) fetchedAt.set(file.target, last);
    }
    let changed = false;
    for (const plan of planImport(files, fetchedAt)) {
      const entry = byIndex.get(plan.index);
      if (entry === undefined) continue;
      if (earlier.has(plan.index)) {
        // すでに書いた CSV。新しい CSV に置き換わるときだけ、使わなかったことにする
        if (plan.state === "superseded") entry.state = "superseded";
        continue;
      }
      if (plan.state === "superseded") {
        entry.state = "superseded";
        delete entry.table;
        progress();
      } else if (plan.state === "older") {
        entry.state = "older";
        progress();
      } else {
        changed = this.write(entry) || changed;
        progress();
      }
    }
    return changed;
  }

  /** 書く。書けたら true */
  private write(entry: Entry): boolean {
    const candidate = pickImportCandidates(
      importSources(this.deps.db),
      entry.projectKey ?? "",
    ).find((c) => c.cacheKey === entry.targetKey);
    if (candidate === undefined || entry.table === undefined || entry.projectKey === undefined) {
      this.fail(entry, "write-failed");
      return false;
    }
    const parsed = tableToTasks(entry.table, {
      host: candidate.host,
      projectKey: entry.projectKey,
    });
    if (parsed === "shape") {
      this.fail(entry, "bad-format");
      return false;
    }
    try {
      replaceSourceTasks(
        this.deps.db,
        candidate.cacheKey,
        parsed.tasks,
        fetchedAtOf(entry.modified, this.deps.now()),
      );
    } catch {
      // 例外の文には、値が入ることがある。種類だけを持つ
      this.fail(entry, "write-failed");
      return false;
    }
    entry.state = "imported";
    entry.skippedRows = parsed.skipped;
    this.assign(entry, candidate);
    delete entry.table;
    return true;
  }

  // --- 選ぶ ---

  decide(decisions: readonly CsvImportDecision[]): DecideResult {
    this.sweep();
    if (this.deps.job.status().running) return { kind: "busy" };
    const issues = this.validate(decisions);
    if (issues.length > 0) return { kind: "invalid", issues };

    const sources = importSources(this.deps.db);
    const decided: Entry[] = [];
    let changed = false;
    for (const decision of decisions) {
      const entry = this.entries[decision.index];
      if (entry === undefined) continue;
      if (decision.action === "ignore") {
        entry.state = "ignored";
        delete entry.table;
      } else if (decision.action === "target") {
        const key = entry.projectKey ?? "";
        const candidate = pickImportCandidates(sources, key).find((c) => c.id === decision.target);
        if (candidate === undefined) continue;
        this.choices.set(key, candidate.cacheKey);
        this.assign(entry, candidate);
        decided.push(entry);
      } else {
        // それでも取り込む
        changed = this.write(entry) || changed;
      }
    }
    // 同じ取り込みの、同じプロジェクトキーの選択待ちは、選ばれた取り込み先を使い回す
    for (const entry of this.entries) {
      if (entry.state !== "waiting" || decided.includes(entry)) continue;
      const remembered = this.choices.get(entry.projectKey ?? "");
      const candidate = pickImportCandidates(sources, entry.projectKey ?? "").find(
        (c) => c.cacheKey === remembered,
      );
      if (candidate !== undefined && decisions.every((d) => d.index !== entry.index)) {
        this.assign(entry, candidate);
        decided.push(entry);
      }
    }
    if (decided.length > 0) changed = this.settle(decided, () => undefined) || changed;
    if (changed) this.deps.job.markChanged();
    this.touch();
    return { kind: "ok", state: this.state() };
  }

  private validate(decisions: readonly CsvImportDecision[]): DecisionIssue[] {
    const issues: DecisionIssue[] = [];
    const sources = importSources(this.deps.db);
    const seen = new Set<number>();
    decisions.forEach((decision, position) => {
      const path = `decisions[${String(position)}]`;
      const entry = this.entries[decision.index];
      if (entry === undefined || seen.has(decision.index)) {
        issues.push({ path, code: "unknown-index" });
        return;
      }
      seen.add(decision.index);
      if (decision.action === "force") {
        if (entry.state !== "older" || entry.table === undefined) {
          issues.push({ path, code: "bad-state" });
        }
        return;
      }
      if (entry.state !== "waiting") {
        issues.push({ path, code: "bad-state" });
        return;
      }
      if (decision.action === "target") {
        const known = pickImportCandidates(sources, entry.projectKey ?? "").some(
          (c) => c.id === decision.target,
        );
        if (!known) issues.push({ path, code: "unknown-target" });
      }
    });
    return issues;
  }

  // --- 閉じる、捨てる ---

  /** 取り込みの結果を閉じ、選択待ちを捨てる。進んでいる間は何もしない */
  clear(): CsvImportState {
    if (!this.active) {
      this.entries = [];
      this.choices = new Map();
      this.finishedAt = null;
      this.stopTimer();
    }
    return this.state();
  }

  // --- 預かる時間 ---

  /** 最後の操作の時刻を新しくし、預かっているものがあれば、捨てる時刻に合わせて見に行く */
  private touch(): void {
    this.touchedAt = this.deps.now().getTime();
    this.stopTimer();
    if (!this.holding()) return;
    this.timer = setTimeout(() => {
      this.sweep();
    }, this.ttl + 20);
    this.timer.unref();
  }

  private holding(): boolean {
    return this.entries.some((e) => e.table !== undefined);
  }

  private stopTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** 最後の操作から預かる時間が過ぎていたら、選択待ちを「選ばれなかった」にし、古いもののやり直しの種を捨てる */
  private sweep(): void {
    if (this.active || !this.holding()) return;
    if (this.deps.now().getTime() - this.touchedAt < this.ttl) return;
    for (const entry of this.entries) {
      if (entry.state === "waiting") entry.state = "expired";
      if (entry.state === "expired" || entry.state === "older") delete entry.table;
    }
    this.stopTimer();
  }

  private log(): void {
    const count = (state: FileState) => this.entries.filter((e) => e.state === state).length;
    // 件数だけ。ファイルの名前、取得元の名前、CSV の中身は入れない
    this.deps.logger.info(
      `CSV を取り込みました(取り込み${String(count("imported"))}件、失敗${String(count("failed"))}件、選択待ち${String(count("waiting"))}件)`,
    );
  }
}

function candidateView(candidate: ImportCandidate) {
  return {
    id: candidate.id,
    projectNames: candidate.projectNames,
    host: candidate.host,
    key: candidate.key,
    csvPath: candidate.csvPath,
  };
}

function fetchedAtTime(modified: number, now: Date): number {
  return Date.parse(fetchedAtOf(modified, now));
}
