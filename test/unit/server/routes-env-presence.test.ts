import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp | undefined;
afterEach(() => {
  t?.close();
  vi.restoreAllMocks();
});

const save = async (app: TestApp, body: unknown) => {
  const res = await app.app.request(`${BASE}/api/settings`, json(body));
  expect(res.status).toBe(200);
};

describe("GET /api/env-presence", () => {
  it("保存済みの設定の名前ごとに、ある・ないを返す。値は返さない", async () => {
    t = makeApp({
      env: { GITHUB_TOKEN: "secret-gh", GITHUB_TOKEN_X: "secret-x", GITLAB_TOKEN: "" },
    });
    await save(t, {
      revision: 0,
      projects: [{ name: "A", sources: ["https://github.com/o/r"] }],
      credentials: [{ urlPrefix: "https://github.com/x/", tokenEnv: "GITHUB_TOKEN_X" }],
      members: [],
    });
    const res = await t.app.request(`${BASE}/api/env-presence`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      entries: [
        { name: "BACKLOG_API_KEY", present: false },
        { name: "GITHUB_TOKEN", present: true },
        { name: "GITLAB_TOKEN", present: false },
        { name: "GITHUB_TOKEN_X", present: true },
      ],
    });
    expect(text).not.toContain("secret");
  });

  it("クエリで名前を渡しても、調べない", async () => {
    t = makeApp({ env: { OTHER_SECRET: "v" } });
    const res = await t.app.request(`${BASE}/api/env-presence?name=OTHER_SECRET`);
    const body = (await res.json()) as { entries: { name: string }[] };
    expect(body.entries.map((e) => e.name)).not.toContain("OTHER_SECRET");
  });

  it("調べる名前が200件を超えるときは 422 too-many", async () => {
    t = makeApp();
    const credentials = Array.from({ length: 100 }, (_, i) => ({
      urlPrefix: `https://github.com/o${String(i)}/`,
      tokenEnv: `T_${String(i)}`,
    }));
    await save(t, {
      revision: 0,
      projects: [{ name: "A", key: "K", sources: ["https://github.com/o/r"] }],
      credentials,
      members: [],
    });
    const res = await t.app.request(`${BASE}/api/env-presence`);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ errors: [{ path: "", code: "too-many" }] });
  });

  it("Host と Origin の検査を通る", async () => {
    t = makeApp();
    expect((await t.app.request("http://evil.example/api/env-presence")).status).toBe(403);
    expect(
      (
        await t.app.request(`${BASE}/api/env-presence`, {
          headers: { origin: "https://evil.example" },
        })
      ).status,
    ).toBe(403);
  });

  it("外部への要求を起こさない", async () => {
    t = makeApp();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await t.app.request(`${BASE}/api/env-presence`);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
