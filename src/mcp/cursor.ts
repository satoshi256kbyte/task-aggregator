// list_tasks のページ送りの cursor(specs/015-mcp-read/research.md R3)。サーバーは cursor を持たない。
// 次の位置、入力の指紋、控えの generation を入れる。入力が違うか、途中で控えが変わったら断り、最初から読み直させる。
import { createHash } from "node:crypto";

export interface CursorState {
  /** 次のページの先頭が、何件目か(0 から) */
  offset: number;
  /** 絞り込みと limit を含めた入力の指紋 */
  fingerprint: string;
  /** cursor を作ったときの控えの generation */
  generation: number;
}

const VERSION = 1;
/** これより長い文字は、作った cursor ではない */
const MAX_CURSOR_LENGTH = 512;

export function encodeCursor(state: CursorState): string {
  const body = { v: VERSION, o: state.offset, f: state.fingerprint, g: state.generation };
  return Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** 読めない cursor は null。外から来た文字なので、形を1つずつ確かめる */
export function decodeCursor(text: string): CursorState | null {
  if (text.length === 0 || text.length > MAX_CURSOR_LENGTH || !/^[A-Za-z0-9_-]+$/.test(text)) {
    return null;
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { v, o, f, g } = body as Record<string, unknown>;
  if (v !== VERSION || !isCount(o) || typeof f !== "string" || !isCount(g)) return null;
  return { offset: o, fingerprint: f, generation: g };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    // キーワードの配列は集合として扱う。並べ替えと大文字と小文字の違いで、別の入力にしない
    return (value as unknown[])
      .map((item) => (typeof item === "string" ? item.toLowerCase() : item))
      .sort();
  }
  return value;
}

/** 入力の指紋。キーの順、配列の値の順、大文字と小文字によらず同じになる */
export function fingerprint(input: Readonly<Record<string, unknown>>): string {
  const entries = Object.keys(input)
    .filter((key) => input[key] !== undefined)
    .sort()
    .map((key) => [key, canonical(input[key])]);
  return createHash("sha256").update(JSON.stringify(entries)).digest("base64url").slice(0, 22);
}

export type Page<T> = { ok: true; items: T[]; nextCursor: string | null } | { ok: false };

/** items は並べ終えた全部。cursor が、この入力とこの控えのものでなければ断る */
export function paginate<T>(
  items: readonly T[],
  request: { limit: number; cursor?: string },
  inputFingerprint: string,
  generation: number,
): Page<T> {
  let offset = 0;
  if (request.cursor !== undefined) {
    const state = decodeCursor(request.cursor);
    if (
      state === null ||
      state.fingerprint !== inputFingerprint ||
      state.generation !== generation ||
      state.offset > items.length
    ) {
      return { ok: false };
    }
    offset = state.offset;
  }
  const end = offset + request.limit;
  return {
    ok: true,
    items: items.slice(offset, end),
    nextCursor:
      end < items.length
        ? encodeCursor({ offset: end, fingerprint: inputFingerprint, generation })
        : null,
  };
}
