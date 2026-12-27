import { Hono } from "hono";
import { assigneeEntries, buildAssigneeIndex, listPeople } from "../../core/assignee";
import type { AssigneesResponse } from "../../core/messages";
import { readCache } from "../../db/cache-read";
import type { Db } from "../../db/open";
import { readSettings } from "../../db/settings-read";

/**
 * `GET /api/assignees`。全案件の控えの課題と、担当者の対応表の人から、名寄せの一覧を作る(docs/画面構成.md)。
 * 控えと設定を読むだけで、外へは通信しない
 */
export function assigneesRoutes(db: Db): Hono {
  const routes = new Hono();
  routes.get("/", (c) => {
    const { members } = readSettings(db).settings;
    const people = listPeople(buildAssigneeIndex(assigneeEntries(readCache(db)), members));
    return c.json<AssigneesResponse>({ people });
  });
  return routes;
}
