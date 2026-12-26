import { Hono } from "hono";
import { validateSettings } from "../../config/settings-validate";
import type {
  ConflictResponse,
  SettingsResponse,
  ValidationErrorResponse,
} from "../../core/messages";
import type { Db } from "../../db/open";
import { readRevision, readSettings } from "../../db/settings-read";
import { saveSettings } from "../../db/settings-write";

/** 受け取る本文の大きさの上限。超えたら、中身を読まずに断る */
const MAX_BODY_CHARS = 1_000_000;

function invalid(path: string, code: string): ValidationErrorResponse {
  return { errors: [{ path, code }] };
}

/** `GET` と `PUT /api/settings`。応答の形は docs/画面構成.md「HTTP API」のとおり */
export function settingsRoutes(db: Db): Hono {
  const routes = new Hono();

  routes.get("/", (c) => {
    const { settings } = readSettings(db);
    return c.json<SettingsResponse>(settings);
  });

  routes.put("/", async (c) => {
    const text = await c.req.text();
    if (text.length > MAX_BODY_CHARS) return c.json(invalid("", "too-large"), 422);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return c.json(invalid("", "invalid-json"), 422);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return c.json(invalid("", "invalid-type"), 422);
    }
    const { revision, ...document } = body as Record<string, unknown>;
    if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0) {
      return c.json(
        invalid("/revision", revision === undefined ? "required" : "invalid-type"),
        422,
      );
    }

    // `revision` が違えば、中身の検査もせずに断る(別のタブなどで設定が変わったときに、上書きして消さないため)
    const current = readRevision(db);
    if (revision !== current) return c.json<ConflictResponse>({ revision: current }, 409);

    const checked = validateSettings(document);
    if (!checked.ok) return c.json<ValidationErrorResponse>({ errors: checked.errors }, 422);

    const saved = saveSettings(db, checked.value, revision);
    if (!saved.ok) return c.json<ConflictResponse>({ revision: saved.revision }, 409);
    return c.json<SettingsResponse>(readSettings(db).settings);
  });

  return routes;
}
