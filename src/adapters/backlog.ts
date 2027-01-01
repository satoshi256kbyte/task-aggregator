// Backlog(docs/外部API.md「Backlog」)。認証はクエリの apiKey。
import { backlogBase, hostOf } from "./endpoints";
import type { ResolvedSource } from "../config/settings";
import { normalizeTask, toDate } from "../core/normalize";
import { extractRefs, withRefs } from "../core/refs";
import type { Task } from "../core/types";
import {
  collectPages,
  exhaustedOf,
  PAGE_LIMIT,
  requestJson,
  type CallMeter,
  type HttpContext,
} from "./http";
import {
  addRefs,
  expectArray,
  invalidResponse,
  isRecord,
  lastSegment,
  restResume,
  text,
  textAt,
  textsAt,
} from "./json";
import type { CommentResult, FetchOptions, FetchResult } from "./types";

const PER_PAGE = 100;
/** Backlog の「完了」の状態の id */
const CLOSED_STATUS_ID = 4;

/** 課題の応答の親(`parentIssueId`)。数の id で、課題キーではない。なし、null、数でないときは null */
function parentIssueIdOf(raw: unknown): number | null {
  const value = isRecord(raw) ? raw["parentIssueId"] : undefined;
  return typeof value === "number" ? value : null;
}

function toTask(raw: unknown, host: string): Task | null {
  if (!isRecord(raw)) return null;
  const key = text(raw["issueKey"]);
  const title = text(raw["summary"]);
  const status = textAt(raw, "status", "name");
  const updatedAt = text(raw["updated"]);
  if (key === null || title === null || status === null || updatedAt === null) return null;
  const statusId = isRecord(raw["status"]) ? raw["status"]["id"] : undefined;
  const id = `backlog:${host}/${key}`;
  const task = normalizeTask({
    id,
    kind: "issue",
    service: "backlog",
    title,
    status,
    closed: statusId === CLOSED_STATUS_ID,
    assignees: [textAt(raw, "assignee", "name")],
    tags: textsAt(raw, "category", "name"),
    milestones: textsAt(raw, "milestone", "name"),
    start: text(raw["startDate"]),
    due: text(raw["dueDate"]),
    // 課題の応答に完了日の項目がなく、履歴の呼び出しも増やさない(docs/外部API.md)
    closedAt: null,
    url: `https://${host}/view/${key}`,
    updatedAt,
  });
  return withRefs(task, `${title}\n${text(raw["description"]) ?? ""}`);
}

export async function fetchBacklog(
  source: ResolvedSource,
  token: string,
  options: FetchOptions,
): Promise<FetchResult> {
  const base = backlogBase(source);
  const ctx: HttpContext = {
    allowedHost: hostOf(base),
    sourceLabel: source.label,
    headers: {},
    service: "backlog",
    meter: options.meter,
  };

  const projectKey = lastSegment(new URL(source.url).pathname);
  const projectQuery = new URLSearchParams({ apiKey: token });
  const project = await requestJson(
    ctx,
    `${base}/projects/${encodeURIComponent(projectKey)}?${projectQuery.toString()}`,
  );
  const projectId = isRecord(project.json) ? project.json["id"] : undefined;
  if (typeof projectId !== "number") throw invalidResponse(source.label);

  const refetch = options.refetch;
  const since = refetch === undefined ? toDate(options.since) : null;
  // 親は数の id で返るので、今回読んだ課題の id から課題キーへ引く。親の詳細は呼ばない(docs/外部API.md)
  const taskIdOf = new Map<number, string>();
  const parentOf = new Map<string, number>();
  const pages = await collectPages<Task>(
    async (position) => {
      // 続きの位置はページの番号(1 から)。Backlog の API は offset なので、呼ぶときに直す(docs/データ構造.md)
      const page = position === null ? 1 : Number(position);
      const offset = (page - 1) * PER_PAGE;
      const query = new URLSearchParams({
        "projectId[]": String(projectId),
        count: String(PER_PAGE),
        offset: String(offset),
        sort: refetch === undefined ? "updated" : "created",
        order: refetch === undefined ? "desc" : "asc",
        apiKey: token,
      });
      if (since !== null) query.set("updatedSince", since);
      const { json } = await requestJson(ctx, `${base}/issues?${query.toString()}`);
      const raw = expectArray(json, source.label);
      const items = raw.flatMap((r) => {
        const task = toTask(r, source.host);
        if (task === null) return [];
        const issueId = isRecord(r) ? r["id"] : undefined;
        if (typeof issueId === "number") taskIdOf.set(issueId, task.id);
        const parent = parentIssueIdOf(r);
        if (parent !== null) parentOf.set(task.id, parent);
        return task;
      });
      return { items, next: raw.length < PER_PAGE ? null : String(page + 1) };
    },
    restResume(refetch?.resume),
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  // 全部取り直しの続きは、止まったページの1つ前から。回の間に課題が消えても取りこぼさない
  const next =
    refetch !== undefined && pages.next !== null ? String(Number(pages.next) - 1) : pages.next;
  const unresolved = new Set<string>();
  const tasks = pages.items.map((task) => {
    const parent = parentOf.get(task.id);
    if (parent === undefined) return task;
    const parentId = taskIdOf.get(parent);
    if (parentId === undefined) {
      unresolved.add(task.id);
      return task;
    }
    // 自分自身を親にした壊れた応答は、親なしにする
    return parentId === task.id ? task : { ...task, parentId };
  });
  return { tasks, complete: pages.complete, next, unresolvedParents: unresolved };
}

/** 「課題にコメント」の活動の種類(docs/外部API.md) */
const COMMENT_ACTIVITY_TYPE = "3";

/**
 * 課題へのコメントの活動を、取得元の単位でまとめて読む(docs/外部API.md「本文とコメント」)。
 * 続きの位置は最後に読んだ活動の ID。`minId` は公式に「最小ID」とだけあり、含むかは決まらないので、
 * 含んでも同じ結果になるよう、読み直しても無害な統合にしてある(research.md R-03)
 */
export async function fetchBacklogComments(
  source: ResolvedSource,
  token: string,
  since: string | null,
  meter?: CallMeter,
): Promise<CommentResult> {
  const base = backlogBase(source);
  const ctx: HttpContext = {
    allowedHost: hostOf(base),
    sourceLabel: source.label,
    headers: {},
    service: "backlog",
    meter,
  };
  const projectKey = lastSegment(new URL(source.url).pathname);
  const refs = new Map<string, string[]>();
  let last = since;
  // 残りが 0 なら、始めずに途中として返す(FR-004)
  if (exhaustedOf(ctx)()) return { refs, next: since, status: "partial" };

  const pages = await collectPages<never>(
    async (position) => {
      const minId = position ?? since;
      const query = new URLSearchParams({
        "activityTypeId[]": COMMENT_ACTIVITY_TYPE,
        count: String(PER_PAGE),
        order: "asc",
        apiKey: token,
      });
      if (minId !== null) query.set("minId", minId);
      const { json } = await requestJson(
        ctx,
        `${base}/projects/${encodeURIComponent(projectKey)}/activities?${query.toString()}`,
        { kind: "comments" },
      );
      const raw = expectArray(json, source.label);
      let maxId = minId === null ? -1 : Number(minId);
      for (const item of raw) {
        if (!isRecord(item)) continue;
        const activityId = item["id"];
        if (typeof activityId === "number") maxId = Math.max(maxId, activityId);
        const key = textAt(item, "project", "projectKey");
        const content = isRecord(item["content"]) ? item["content"] : undefined;
        const keyId = content?.["key_id"];
        const comment = textAt(content, "comment", "content");
        if (key === null || typeof keyId !== "number" || comment === null) continue;
        const id = `backlog:${source.host}/${key}-${String(keyId)}`;
        // 文はここで参照に変えて捨てる(R-04)
        addRefs(refs, id, extractRefs(comment, id));
      }
      if (maxId >= 0) last = String(maxId);
      // 件数が満たないか、位置が進まなければ、最後のページ
      const progressed = minId === null || String(maxId) !== minId;
      return { items: [], next: raw.length < PER_PAGE || !progressed ? null : String(maxId) };
    },
    null,
    PAGE_LIMIT,
    exhaustedOf(ctx),
  );
  return { refs, next: last, status: pages.complete ? "done" : "partial" };
}
