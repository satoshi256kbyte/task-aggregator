// 更新と全部取り直しの1回分を組み立て、裏の処理(RefreshJob)に渡す(docs/全体構成.md「更新」「全部取り直す」)。
// 取得元を1つずつ取り、取り終えた取得元ごとに控えを保存する。途中でコンテナを止めても、保存済みの分は残る。
import { fetchComments, fetchSource } from "../adapters";
import { withApiOverrides } from "../config/api-base";
import type { ApiOverrides } from "../config/env";
import { lookupToken } from "../config/env";
import type { CredentialRule, Project, ResolvedSource } from "../config/settings";
import type { SourceError } from "../core/errors";
import type { ViewScope } from "../core/messages";
import type { CacheFile } from "../core/types";
import { sourcesInScope } from "../core/view-state";
import { readCache } from "../db/cache-read";
import { saveCacheSources } from "../db/cache-write";
import type { Db } from "../db/open";
import type { SyncMemory } from "./board";
import { loadBoardSettings } from "./board";
import type { Logger } from "./log";
import type { RefreshWork, RefreshWorkResult } from "./refresh-job";
import { RateLimitGate, notificationsFor, refreshSources } from "./sync/refresh";
import type { RefreshDeps, SourceOutcome } from "./sync/refresh";
import { notificationsForRefetch, refetchSources } from "./sync/refetch";

export interface SyncEnv {
  db: Db;
  env: Readonly<Record<string, string | undefined>>;
  overrides: ApiOverrides;
  memory: SyncMemory;
  logger: Logger;
  now?: () => Date;
  /** 呼び出しが多すぎると断られた取得元を、次の回まで覚える */
  gate: RateLimitGate;
}

type ErrorEntry = SyncMemory["errors"] extends Map<string, infer V> ? V : never;

function errorEntry(error: SourceError): ErrorEntry {
  const entry: ErrorEntry = { kind: error.kind };
  if (error.status !== undefined) entry.status = error.status;
  if (error.envNames !== undefined) entry.envNames = error.envNames;
  if (error.waitMinutes !== undefined) entry.waitMinutes = error.waitMinutes;
  return entry;
}

/** 直近の結果を、メモリの中の状態に入れる。控えには入れない */
function remember(memory: SyncMemory, outcome: SourceOutcome): void {
  const key = outcome.sourceKey;
  if (outcome.error === undefined) memory.errors.delete(key);
  else memory.errors.set(key, errorEntry(outcome.error));
  // 課題の取得が失敗した取得元は、コメントを読んでいないので、前の印のまま
  if (outcome.result === "failed") return;
  if (outcome.comments === undefined) memory.comments.delete(key);
  else memory.comments.set(key, outcome.comments);
  if (outcome.waitMinutes === undefined) memory.incompleteWaits.delete(key);
  else memory.incompleteWaits.set(key, outcome.waitMinutes);
  if (outcome.reviewFailed === true) memory.reviewFailed.add(key);
  else memory.reviewFailed.delete(key);
}

function depsOf(rules: readonly CredentialRule[], sync: SyncEnv): RefreshDeps {
  return {
    fetchSource,
    fetchComments,
    lookupToken: (source, projectKey) => lookupToken(source, rules, projectKey, sync.env),
    // Web では、送る前の確かめはしない(製品の記述から外れた。research R1)
    needsConfirmation: () => false,
    confirmDestination: () => Promise.resolve(true),
    now: sync.now ?? (() => new Date()),
  };
}

/** タスクの中身が変わったか。`fetchedAt` などの取得元の項目だけの変化は、変わったとしない */
function tasksChanged(before: CacheFile, after: CacheFile, key: string): boolean {
  const old = before.sources[key]?.tasks ?? [];
  const next = after.sources[key]?.tasks ?? [];
  return JSON.stringify(old) !== JSON.stringify(next);
}

function usedKeysOf(projects: readonly Project[]): Set<string> {
  return new Set(projects.flatMap((p) => p.sources.map((s) => s.key)));
}

function resultOf(outcomes: readonly SourceOutcome[], changed: boolean): RefreshWorkResult {
  return {
    changed,
    failed: outcomes.flatMap((o) =>
      o.error === undefined ? [] : [{ sourceKey: o.sourceKey, kind: o.error.kind }],
    ),
  };
}

/** 更新の1回分。案件がない、範囲にない取得元しかないときは null(404) */
export function refreshWork(
  sync: SyncEnv,
  projectName: string,
  scope: ViewScope,
): RefreshWork | null {
  const { projects, credentials } = loadBoardSettings(sync.db);
  const project = projects.find((p) => p.name === projectName);
  if (project === undefined) return null;
  const sources = sourcesInScope(project.sources, scope).map((s) =>
    withApiOverrides(s, sync.overrides),
  );
  const deps = depsOf(credentials, sync);
  const usedKeys = usedKeysOf(projects);
  return {
    total: sources.length,
    run: async (progress) => {
      const outcomes: SourceOutcome[] = [];
      let changed = false;
      for (const source of sources) {
        const before = readCache(sync.db);
        const result = await refreshSources([source], before, deps, sync.gate, project.key);
        save(sync, result.cache, source, usedKeys);
        changed = changed || tasksChanged(before, result.cache, source.key);
        for (const outcome of result.outcomes) remember(sync.memory, outcome);
        outcomes.push(...result.outcomes);
        progress();
      }
      // 案件名、取得元の表示名、HTTP の状態の番号だけで作った文(トークンと URL のクエリは入らない)
      for (const note of notificationsFor(project.name, outcomes)) sync.logger.info(note);
      return resultOf(outcomes, changed);
    },
  };
}

/** 全部取り直しの1回分。全部の案件の取得元を、同じ取得元は1回だけ取る */
export function refetchWork(sync: SyncEnv): RefreshWork {
  const { projects, credentials } = loadBoardSettings(sync.db);
  const seen = new Set<string>();
  const targets = projects.flatMap((project) =>
    project.sources.flatMap((source) => {
      if (seen.has(source.key)) return [];
      seen.add(source.key);
      return [
        {
          projectName: project.name,
          source: withApiOverrides(source, sync.overrides),
          ...(project.key === undefined ? {} : { projectKey: project.key }),
        },
      ];
    }),
  );
  const deps = depsOf(credentials, sync);
  const usedKeys = usedKeysOf(projects);
  return {
    total: targets.length,
    run: async (progress) => {
      const outcomes: SourceOutcome[] = [];
      const notes: string[] = [];
      let changed = false;
      for (const target of targets) {
        const before = readCache(sync.db);
        const result = await refetchSources([target], before, deps, sync.gate);
        save(sync, result.cache, target.source, usedKeys);
        changed = changed || tasksChanged(before, result.cache, target.source.key);
        for (const outcome of result.outcomes) remember(sync.memory, outcome);
        outcomes.push(...result.outcomes);
        notes.push(...notificationsForRefetch(result.outcomes));
        progress();
      }
      for (const note of notes) sync.logger.info(note);
      return resultOf(outcomes, changed);
    },
  };
}

function save(
  sync: SyncEnv,
  cache: CacheFile,
  source: ResolvedSource,
  usedKeys: ReadonlySet<string>,
): void {
  const { failed } = saveCacheSources(sync.db, cache, [source.key], usedKeys);
  // 例外の文には値が入ることがあるので、取得元の表示名だけを出す
  if (failed.length > 0) sync.logger.error(`控えを保存できませんでした: ${source.label}`);
}
