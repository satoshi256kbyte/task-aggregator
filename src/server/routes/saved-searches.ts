import { Hono } from "hono";
import type { ErrorResponse, ValidationErrorResponse } from "../../core/messages";
import { validateSavedSearchInput } from "../../core/saved-search";
import {
  deleteSavedSearch,
  insertSavedSearch,
  projectIdByName,
  readSavedSearches,
} from "../../db/saved-searches";
import type { Db } from "../../db/open";

const shape = (path: string): ValidationErrorResponse => ({ errors: [{ path, code: "shape" }] });

function projectOf(db: Db, name: unknown): number | null {
  return typeof name === "string" && name !== "" ? projectIdByName(db, name) : null;
}

export function savedSearchRoutes(db: Db): Hono {
  const routes = new Hono();
  routes.post("/", async (c) => {
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json(shape(""), 422);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json(shape(""), 422);
    }
    const record = body as Record<string, unknown>;
    const projectName = record.project;
    const projectId = projectOf(db, projectName);
    if (projectId === null) {
      return typeof projectName === "string"
        ? c.json<ErrorResponse>({ error: "not-found" }, 404)
        : c.json(shape("project"), 422);
    }
    const validation = validateSavedSearchInput({
      name: record.name,
      match: record.match,
      keywords: record.keywords,
    });
    if (!validation.ok) return c.json({ errors: validation.errors }, 422);
    const duplicate = readSavedSearches(db, projectId).some(
      (saved) => saved.name.toLowerCase() === validation.value.name.toLowerCase(),
    );
    if (duplicate) return c.json({ errors: [{ path: "name", code: "name-duplicate" }] }, 422);
    try {
      const saved = insertSavedSearch(
        db,
        projectId,
        validation.value.name,
        validation.value.match,
        validation.value.keywords,
      );
      return c.json(
        {
          id: saved.id,
          project: projectName as string,
          name: saved.name,
          match: saved.match,
          keywords: saved.keywords,
        },
        201,
      );
    } catch {
      return c.json<ErrorResponse>({ error: "internal-error" }, 500);
    }
  });

  routes.delete("/:id", (c) => {
    const id = Number(c.req.param("id"));
    const projectName = c.req.query("project");
    if (!Number.isSafeInteger(id) || id < 1 || projectName === undefined) {
      return c.json<ErrorResponse>({ error: "not-found" }, 404);
    }
    const projectId = projectOf(db, projectName);
    if (projectId === null) return c.json<ErrorResponse>({ error: "not-found" }, 404);
    const saved = deleteSavedSearch(db, id, projectId);
    if (saved === null) return c.json<ErrorResponse>({ error: "not-found" }, 404);
    return c.json({
      id: saved.id,
      project: projectName,
      name: saved.name,
      match: saved.match,
      keywords: saved.keywords,
    });
  });

  return routes;
}
