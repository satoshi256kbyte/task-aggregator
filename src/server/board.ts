// 設定と控えから、ナビゲーションと課題の画面の状態を作る(docs/画面構成.md)。DB を読むだけで、外へは通信しない。
import type { CredentialRule, Project, ResolvedSource } from "../config/settings";
import { parseSettings, parseSource } from "../config/settings";
import type {
  ApiProject,
  BoardState,
  BoardTask,
  CommentStatus,
  CsvImportSummary,
  NavResponse,
  RefreshStatus,
  RefetchSummary,
  SavedSearchSummary,
  ViewScope,
} from "../core/messages";
import { openableUrl } from "../core/open-url";
import type { CacheFile, Service } from "../core/types";
import { buildState } from "../core/view-state";
import type { SourceErrors } from "../core/view-state";
import { readCache } from "../db/cache-read";
import { projectIdByName, readSavedSearches } from "../db/saved-searches";
import type { Db } from "../db/open";
import { projectsWithoutSources, readSettings } from "../db/settings-read";

const SERVICE_ORDER: readonly Service[] = ["backlog", "github", "gitlab"];

/** 直近の更新の結果のうち、控えには入れず、メモリの中だけで持つもの(docs/画面構成.md「取得元ごとの状態」) */
export interface SyncMemory {
  errors: Map<string, SourceErrors extends ReadonlyMap<string, infer V> ? V : never>;
  comments: Map<string, CommentStatus>;
  reviewFailed: Set<string>;
  incompleteWaits: Map<string, number>;
}

export function emptySyncMemory(): SyncMemory {
  return {
    errors: new Map(),
    comments: new Map(),
    reviewFailed: new Set(),
    incompleteWaits: new Map(),
  };
}

function refetchSummary(projects: readonly Project[]): RefetchSummary {
  const seen = new Set<string>();
  const api: Record<Service, number> = { backlog: 0, github: 0, gitlab: 0 };
  let csv = 0;
  for (const project of projects) {
    for (const source of project.sources) {
      if (seen.has(source.key)) continue;
      seen.add(source.key);
      if (source.csv !== undefined) csv += 1;
      else api[source.service] += 1;
    }
  }
  return { api, csv };
}

export interface LoadedBoardSettings {
  projects: Project[];
  /** 正規化したトークンの割り当て。重なった行は使わない */
  credentials: CredentialRule[];
  members: { name: string; accounts: string[] }[];
  milestoneGroups: { name: string; milestones: string[] }[];
}

/**
 * DB の設定を、取得元(`ResolvedSource`)にする。CSV のパスはコンテナの中の絶対パスなので、
 * ホームとワークスペースの場所は使わない。
 */
export function loadBoardSettings(db: Db): LoadedBoardSettings {
  const { settings } = readSettings(db);
  const { projects, credentials } = parseSettings(settings.projects, settings.credentials, {
    origin: "user",
    home: "/",
  });
  return {
    projects,
    credentials,
    members: settings.members,
    milestoneGroups: settings.milestoneGroups,
  };
}

function savedSearchesForProject(db: Db, projectName: string): SavedSearchSummary[] {
  const projectId = projectIdByName(db, projectName);
  if (projectId === null) return [];
  return readSavedSearches(db, projectId).map(({ id, name, match, keywords }) => ({
    id,
    name,
    match,
    keywords,
  }));
}

/** 案件の取得元の `sourceId` ごとに、設定の `sources` の中の最初の位置(同じ取得元が2行あれば、上を使う) */
function sourcePositions(
  raw: ApiProject | undefined,
  rules: readonly CredentialRule[],
): Map<string, number> {
  const positions = new Map<string, number>();
  (raw?.sources ?? []).forEach((source, index) => {
    const parsed = parseSource(source, rules, { origin: "user", home: "/" });
    if (parsed !== null && !positions.has(parsed.sourceId)) positions.set(parsed.sourceId, index);
  });
  return positions;
}

const NO_CSV_IMPORT: CsvImportSummary = { running: false, done: 0, total: 0, waiting: 0 };

export function buildNav(
  db: Db,
  memory: SyncMemory,
  cacheRebuilt = false,
  csvImport: CsvImportSummary = NO_CSV_IMPORT,
): NavResponse {
  const { projects, credentials } = loadBoardSettings(db);
  const raw = readSettings(db).settings.projects;
  return {
    projects: projects.map((project) => {
      const positions = sourcePositions(
        raw.find((p) => p.name === project.name),
        credentials,
      );
      return {
        name: project.name,
        savedSearches: savedSearchesForProject(db, project.name),
        services: SERVICE_ORDER.filter((service) =>
          project.sources.some((s) => s.service === service),
        ).map((service) => ({
          service,
          sources: project.sources
            .filter((s) => s.service === service)
            .map((s) => {
              const position = positions.get(s.sourceId);
              return {
                key: s.key,
                label: s.label,
                url: s.url,
                failed: memory.errors.has(s.key),
                ...(position === undefined ? {} : { position }),
              };
            }),
        })),
      };
    }),
    missingConnections: projectsWithoutSources(db),
    cacheRebuilt,
    refetch: refetchSummary(projects),
    csvImport,
  };
}

export interface ScopeQuery {
  project: string;
  service?: string;
  source?: string;
}

/** クエリを範囲にする。案件にないサービスと取得元は null */
function scopeOf(query: ScopeQuery, project: Project): ViewScope | null {
  if (query.source !== undefined) {
    return project.sources.some((s) => s.key === query.source)
      ? { kind: "source", sourceKey: query.source }
      : null;
  }
  if (query.service !== undefined) {
    const service = SERVICE_ORDER.find((s) => s === query.service);
    return service !== undefined && project.sources.some((s) => s.service === service)
      ? { kind: "service", service }
      : null;
  }
  return { kind: "project" };
}

/** タスクの id ごとに、開いてよい URL を引く。取得元ごとに、その取得元の URL の条件で検査する */
function openUrls(sources: readonly ResolvedSource[], cache: CacheFile): Map<string, string> {
  const urls = new Map<string, string>();
  for (const source of sources) {
    for (const task of cache.sources[source.key]?.tasks ?? []) {
      const url = openableUrl(task.url, source);
      if (url !== null && !urls.has(`${source.key}\n${task.id}`)) {
        urls.set(`${source.key}\n${task.id}`, url);
      }
    }
  }
  return urls;
}

/** 範囲のクエリのある `GET /api/state`。知らない案件と、案件にない範囲は null(404) */
export function buildBoard(
  db: Db,
  query: ScopeQuery,
  memory: SyncMemory,
  refresh: RefreshStatus,
): BoardState | null {
  const { projects, members, milestoneGroups } = loadBoardSettings(db);
  const project = projects.find((p) => p.name === query.project);
  if (project === undefined) return null;
  const scope = scopeOf(query, project);
  if (scope === null) return null;

  const cache = readCache(db);
  const state = buildState(
    project.name,
    scope,
    project.sources.map((s) => ({ key: s.key, service: s.service, label: s.label })),
    cache,
    refresh.running,
    memory.errors,
    members,
    memory.comments,
    memory.reviewFailed,
    memory.incompleteWaits,
    milestoneGroups,
  );
  const urls = openUrls(project.sources, cache);
  const tasks: BoardTask[] = state.tasks.map((task) => {
    const url = urls.get(`${task.sourceKey}\n${task.id}`);
    return url === undefined ? task : { ...task, openUrl: url };
  });
  return {
    projectName: state.projectName,
    scope: state.scope,
    tasks,
    sources: state.sources,
    links: state.links,
    refresh,
  };
}
