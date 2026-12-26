import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp;
beforeEach(() => {
  t = makeApp();
});
afterEach(() => {
  t.close();
});

const doc = {
  projects: [{ name: "試験", sources: ["https://github.com/org/repo"] }],
  credentials: [],
  members: [],
};
const put = (body: unknown) => t.app.request(`${BASE}/api/settings`, json(body));
const get = () => t.app.request(`${BASE}/api/settings`);

describe("GET /api/settings", () => {
  it("revision 0 の空の設定", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revision: 0, projects: [], credentials: [], members: [] });
  });
});

describe("PUT /api/settings", () => {
  it("200 で、保存後の設定と、1 増えた revision を返す", async () => {
    const res = await put({ revision: 0, ...doc });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revision: 1, ...doc });
    expect(await (await get()).json()).toEqual({ revision: 1, ...doc });
  });

  it("revision が違えば 409 で、いまの revision だけを返し、何も書かない。中身の検査もしない", async () => {
    await put({ revision: 0, ...doc });
    const res = await put({ revision: 0, projects: "壊れている", credentials: [], members: [] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ revision: 1 });
    expect(await (await get()).json()).toEqual({ revision: 1, ...doc });
  });

  it("検査で落ちると 422 で、落ちたもの全部を返し、何も書かない。入れた文字列は返らない", async () => {
    const bad = {
      revision: 0,
      projects: [
        { name: "SECRET-NAME", key: "lower", sources: ["ftp://secret.example/x"] },
        { name: "SECRET-NAME", sources: ["https://github.com/o/r"] },
      ],
      credentials: [],
      members: [],
    };
    const res = await put(bad);
    expect(res.status).toBe(422);
    const body = (await res.json()) as { errors: { path: string; code: string }[] };
    expect(body.errors).toEqual([
      { path: "/projects/0/key", code: "invalid-key" },
      { path: "/projects/0/sources/0", code: "invalid-url" },
      { path: "/projects/1/name", code: "duplicate" },
    ]);
    expect(JSON.stringify(body)).not.toContain("SECRET");
    expect(await (await get()).json()).toEqual({
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
    });
  });

  it.each([
    ["JSON でない本文", "not json", "", "invalid-json"],
    ["配列", "[]", "", "invalid-type"],
    ["revision がない", JSON.stringify(doc), "/revision", "required"],
    ["revision が文字列", JSON.stringify({ revision: "0", ...doc }), "/revision", "invalid-type"],
    ["revision が小数", JSON.stringify({ revision: 0.5, ...doc }), "/revision", "invalid-type"],
    ["revision が負", JSON.stringify({ revision: -1, ...doc }), "/revision", "invalid-type"],
  ])("%s は 422", async (_name, body, path, code) => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body,
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path, code }] });
  });

  it("大きすぎる本文は、中身を読まずに 422", async () => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: `{"revision":0,"x":"${"a".repeat(1_000_001)}"}`,
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path: "", code: "too-large" }] });
  });

  it("Content-Type が違えば 415", async () => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ revision: 0, ...doc }),
    });
    expect(res.status).toBe(415);
    expect(await (await get()).json()).toMatchObject({ revision: 0 });
  });
});
