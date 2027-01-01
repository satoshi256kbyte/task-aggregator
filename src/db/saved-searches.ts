import type { Keyword, MatchMode } from "../core/search";
import { usableSavedSearch } from "../core/saved-search";
import type { Db } from "./open";

export interface SavedSearchRecord {
  id: number;
  projectId: number;
  position: number;
  name: string;
  match: MatchMode;
  keywords: Keyword[];
}

interface Row {
  id: number;
  project_id: number;
  position: number;
  name: string;
  match: string;
  keywords: string;
}

function recordOf(row: Row): SavedSearchRecord | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.keywords);
  } catch {
    return null;
  }
  const value = usableSavedSearch({ name: row.name, match: row.match, keywords: parsed });
  if (value === null) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    position: row.position,
    name: value.name,
    match: value.match,
    keywords: value.keywords,
  };
}

export function readSavedSearches(db: Db, projectId: number): SavedSearchRecord[] {
  const rows = db
    .prepare(
      "SELECT id, project_id, position, name, match, keywords FROM saved_searches WHERE project_id = ? ORDER BY position, id",
    )
    .all(projectId) as Row[];
  return rows.flatMap((row) => {
    const value = recordOf(row);
    return value === null ? [] : [value];
  });
}

export function readSavedSearchById(
  db: Db,
  projectId: number,
  id: number,
): SavedSearchRecord | null {
  const row = db
    .prepare(
      "SELECT id, project_id, position, name, match, keywords FROM saved_searches WHERE project_id = ? AND id = ?",
    )
    .get(projectId, id) as Row | undefined;
  return row === undefined ? null : recordOf(row);
}

export function insertSavedSearch(
  db: Db,
  projectId: number,
  name: string,
  match: MatchMode,
  keywords: readonly Keyword[],
): SavedSearchRecord {
  const run = db.transaction(() => {
    const positionRow = db
      .prepare(
        "SELECT COALESCE(MAX(position), -1) AS position FROM saved_searches WHERE project_id = ?",
      )
      .get(projectId) as { position: number };
    const result = db
      .prepare(
        "INSERT INTO saved_searches (project_id, position, name, match, keywords) VALUES (?, ?, ?, ?, ?)",
      )
      .run(projectId, positionRow.position + 1, name, match, JSON.stringify(keywords));
    const row = db
      .prepare(
        "SELECT id, project_id, position, name, match, keywords FROM saved_searches WHERE id = ?",
      )
      .get(Number(result.lastInsertRowid)) as Row;
    const value = recordOf(row);
    if (value === null) throw new Error("saved-search-invalid");
    return value;
  });
  return run.immediate();
}

export function deleteSavedSearch(db: Db, id: number, projectId: number): SavedSearchRecord | null {
  const run = db.transaction(() => {
    const row = db
      .prepare(
        "SELECT id, project_id, position, name, match, keywords FROM saved_searches WHERE id = ? AND project_id = ?",
      )
      .get(id, projectId) as Row | undefined;
    if (row === undefined) return null;
    const value = recordOf(row);
    if (value === null) return null;
    db.prepare("DELETE FROM saved_searches WHERE id = ? AND project_id = ?").run(id, projectId);
    return value;
  });
  return run.immediate();
}

export function projectIdByName(db: Db, name: string): number | null {
  const row = db
    .prepare("SELECT id FROM projects WHERE name = ? ORDER BY position LIMIT 1")
    .get(name) as { id: number } | undefined;
  return row?.id ?? null;
}
