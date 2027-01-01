import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";
import { withIds } from "../../helpers/project-ids";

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
  milestoneGroups: [],
};
const put = (body: unknown) => t.app.request(`${BASE}/api/settings`, json(body));
const get = () => t.app.request(`${BASE}/api/settings`);

describe("GET /api/settings", () => {
  it("revision 0 の空の設定", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    });
  });
});

describe("PUT /api/settings", () => {
  it("200 で、保存後の設定と、1 増えた revision を返す", async () => {
    const res = await put({ revision: 0, ...doc });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revision: 1, ...withIds(doc) });
    expect(await (await get()).json()).toEqual({ revision: 1, ...withIds(doc) });
  });

  it("revision が違えば 409 で、いまの revision だけを返し、何も書かない。中身の検査もしない", async () => {
    await put({ revision: 0, ...doc });
    const res = await put({ revision: 0, projects: "壊れている", credentials: [], members: [] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ revision: 1 });
    expect(await (await get()).json()).toEqual({ revision: 1, ...withIds(doc) });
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
      { path: "projects[0].key", code: "key-format" },
      { path: "projects[0].sources[0]", code: "url-shape" },
      { path: "projects[1].name", code: "name-duplicate" },
    ]);
    expect(JSON.stringify(body)).not.toContain("SECRET");
    expect(await (await get()).json()).toEqual({
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    });
  });

  it.each([
    ["JSON でない本文", "not json", "", "shape"],
    ["配列", "[]", "", "shape"],
    ["revision がない", JSON.stringify(doc), "revision", "shape"],
    ["revision が文字列", JSON.stringify({ revision: "0", ...doc }), "revision", "shape"],
    ["revision が小数", JSON.stringify({ revision: 0.5, ...doc }), "revision", "shape"],
    ["revision が負", JSON.stringify({ revision: -1, ...doc }), "revision", "shape"],
  ])("%s は 422", async (_name, body, path, code) => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body,
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path, code }] });
  });

  it("8 MiB を超える本文は、空の 413 で断り、何も書かない", async () => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: `{"revision":0,"x":"${"a".repeat(8 * 1024 * 1024)}"}`,
    });
    expect(res.status).toBe(413);
    expect(await res.text()).toBe("");
    expect(await (await get()).json()).toMatchObject({ revision: 0 });
  });

  it("8 MiB までの本文は、読んで検査する", async () => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ revision: 0, ...doc, pad: "a".repeat(1024 * 1024) }),
    });
    expect(res.status).toBe(200);
  });

  it("Content-Type が違えば 415", async () => {
    const res = await t.app.request(`${BASE}/api/settings`, {
      method: "PUT",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ revision: 0, ...doc }),
    });
    expect(res.status).toBe(415);
    expect(await res.text()).toBe("");
    expect(await (await get()).json()).toMatchObject({ revision: 0 });
  });
});

describe("案件の id(docs/データ構造.md「設定の保存と案件の id」)", () => {
  const two = {
    projects: [
      { name: "A", sources: ["https://github.com/org/a"] },
      { name: "B", sources: ["https://github.com/org/b"] },
    ],
    credentials: [],
    members: [],
    milestoneGroups: [],
  };

  it("GET は案件の id を返し、そのまま PUT すると、同じ id が続く", async () => {
    await put({ revision: 0, ...two });
    const got = (await (await get()).json()) as { revision: number; projects: { id: number }[] };
    expect(got.projects.map((p) => p.id)).toEqual([1, 2]);
    const res = await put(got);
    expect(res.status).toBe(200);
    const after = (await res.json()) as { projects: { id: number }[] };
    expect(after.projects.map((p) => p.id)).toEqual([1, 2]);
  });

  it("存在しない id は 422 で、id の場所と種類だけを返し、何も書かない", async () => {
    await put({ revision: 0, ...two });
    const res = await put({
      revision: 1,
      ...two,
      projects: [{ id: 77, name: "A", sources: ["https://github.com/org/a"] }],
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path: "projects[0].id", code: "id-unknown" }] });
    expect(((await (await get()).json()) as { revision: number }).revision).toBe(1);
  });

  it("同じ id が2行あれば 422", async () => {
    await put({ revision: 0, ...two });
    const res = await put({
      revision: 1,
      ...two,
      projects: [
        { id: 1, name: "A", sources: ["https://github.com/org/a"] },
        { id: 1, name: "B", sources: ["https://github.com/org/b"] },
      ],
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      errors: [{ path: "projects[1].id", code: "id-duplicate" }],
    });
  });

  it("id が数でなければ 422", async () => {
    const res = await put({
      revision: 0,
      ...two,
      projects: [{ id: "1", name: "A", sources: ["https://github.com/org/a"] }],
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path: "projects[0].id", code: "shape" }] });
  });
});
