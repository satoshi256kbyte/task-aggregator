// CSV の一括取り込みの経路(docs/画面構成.md「CSV の取り込みの API」、docs/セキュリティ.md「CSV のアップロード」)。
// `POST /api/csv-imports` だけが `multipart/form-data` を受け付ける。CSV の名前と中身は、応答、ログ、エラーの文に入れない。
import { Hono } from "hono";
import { MAX_BODY_BYTES, checkUpload, cleanFileName, parseModified } from "../../core/csv-import";
import type {
  CsvImportDecision,
  CsvImportUploadErrors,
  ValidationErrorResponse,
} from "../../core/messages";
import type { CsvImportManager, UploadedCsv } from "../csv-import";

const shape = (path: string): ValidationErrorResponse => ({ errors: [{ path, code: "shape" }] });

/** 読んだ分を数えて、上限を超えたら打ち切る。`Content-Length` がない本文のため */
function limited(body: ReadableStream<Uint8Array>, limit: number): ReadableStream<Uint8Array> {
  let total = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > limit) controller.error(new Error("too-large"));
        else controller.enqueue(chunk);
      },
    }),
  );
}

type Form = { kind: "ok"; form: FormData } | { kind: "too-large" } | { kind: "broken" };

async function readForm(request: Request): Promise<Form> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return { kind: "too-large" };
  if (request.body === null) return { kind: "broken" };
  try {
    const form = await new Response(limited(request.body, MAX_BODY_BYTES), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
    return { kind: "ok", form };
  } catch (error) {
    return error instanceof Error && error.message === "too-large"
      ? { kind: "too-large" }
      : { kind: "broken" };
  }
}

function decisionsOf(body: unknown): CsvImportDecision[] | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const list = (body as Record<string, unknown>)["decisions"];
  if (!Array.isArray(list) || list.length > 50) return null;
  const decisions: CsvImportDecision[] = [];
  for (const item of list as unknown[]) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const { index, action, target } = item as Record<string, unknown>;
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0) return null;
    if (action !== "target" && action !== "ignore" && action !== "force") return null;
    if (action === "target" && typeof target !== "string") return null;
    decisions.push({ index, action, ...(typeof target === "string" ? { target } : {}) });
  }
  return decisions;
}

export function csvImportRoutes(manager: CsvImportManager): Hono {
  const routes = new Hono();

  routes.get("/", (c) => c.json(manager.state()));

  routes.post("/", async (c) => {
    const type = (c.req.header("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
    if (type !== "multipart/form-data") return c.body(null, 415);
    // 更新中、選択待ちが残っているときは、本文を読まずに断る
    if (!manager.canStart()) return c.body(null, 409);
    const read = await readForm(c.req.raw);
    if (read.kind === "too-large") return c.body(null, 413);
    if (read.kind === "broken") return c.json<CsvImportUploadErrors>({ errors: [] }, 422);

    const files = read.form
      .getAll("files")
      .filter((part): part is File => typeof part !== "string");
    const modified = read.form
      .getAll("modified")
      .map((part) => (typeof part === "string" ? part : null));
    if (files.length === 0) return c.json<CsvImportUploadErrors>({ errors: [] }, 422);
    const parts = files.map((file, index) => ({
      name: cleanFileName(file.name),
      size: file.size,
      modified: parseModified(modified[index]),
    }));
    const errors = checkUpload(parts);
    if (errors.length > 0) return c.json<CsvImportUploadErrors>({ errors }, 422);

    // 本文の読み込みが終わってから、始められるかを確かめる(更新中、選択待ちが残っているときは何も受け取らない)
    const uploads: UploadedCsv[] = [];
    for (const [index, file] of files.entries()) {
      const part = parts[index];
      if (part?.modified === null || part === undefined) continue;
      uploads.push({
        name: part.name,
        modified: part.modified,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
    }
    if (!manager.start(uploads)) return c.body(null, 409);
    return c.json(manager.state(), 202);
  });

  routes.post("/decisions", async (c) => {
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json(shape(""), 422);
    }
    const decisions = decisionsOf(body);
    if (decisions === null) return c.json(shape("decisions"), 422);
    const result = manager.decide(decisions);
    if (result.kind === "busy") return c.body(null, 409);
    if (result.kind === "invalid") return c.json({ errors: result.issues }, 422);
    return c.json(result.state);
  });

  routes.delete("/", (c) => c.json(manager.clear()));

  return routes;
}
