import type { MiddlewareHandler } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

const denyAll: MiddlewareHandler = (c) => Promise.resolve(c.body(null, 401));

let t: TestApp | undefined;
afterEach(() => {
  t?.close();
});

describe("認証スロット", () => {
  it("すべて断るものを渡すと、画面と API のすべての入口が断られ、/healthz だけが成功する", async () => {
    t = makeApp({ auth: denyAll });
    const body = { revision: 0, projects: [], credentials: [], members: [] };
    const results = await Promise.all([
      t.app.request(`${BASE}/`),
      t.app.request(`${BASE}/assets/app-abc123.js`),
      t.app.request(`${BASE}/some/route`),
      t.app.request(`${BASE}/api/settings`),
      t.app.request(`${BASE}/api/settings`, json(body)),
      t.app.request(`${BASE}/api/unknown`),
      t.app.request(`${BASE}/api/env-presence`),
    ]);
    expect(results.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401, 401]);
    expect((await t.app.request(`${BASE}/healthz`)).status).toBe(200);
  });

  it("断られたときは、設定が変わらない", async () => {
    t = makeApp({ auth: denyAll });
    await t.app.request(
      `${BASE}/api/settings`,
      json({
        revision: 0,
        projects: [{ name: "A", sources: ["https://github.com/o/r"] }],
        credentials: [],
        members: [],
      }),
    );
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM projects").get()).toEqual({ n: 0 });
  });

  it("既定の allowAll では、いままでどおり通る", async () => {
    t = makeApp();
    expect((await t.app.request(`${BASE}/api/settings`)).status).toBe(200);
  });
});
