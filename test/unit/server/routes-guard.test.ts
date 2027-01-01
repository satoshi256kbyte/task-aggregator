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

const body = {
  revision: 0,
  projects: [{ name: "書かれてはいけない", sources: ["https://github.com/o/r"] }],
  credentials: [],
  members: [],
};

describe("許可リストにない Host と Origin は、どの入口でも 403", () => {
  const targets: [string, string][] = [
    ["GET", "/"],
    ["GET", "/assets/app-abc123.js"],
    ["GET", "/api/settings"],
    ["GET", "/api/unknown"],
    ["GET", "/somewhere"],
  ];

  it.each(targets)("Host が違う %s %s", async (method, path) => {
    const res = await t.app.request(`http://evil.example${path}`, { method });
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("");
  });

  it.each(targets)("Origin が違う %s %s", async (method, path) => {
    const res = await t.app.request(`${BASE}${path}`, {
      method,
      headers: { origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });

  it("PUT /api/settings は、Host が違っても Origin が違っても 403 で、設定は変わらない", async () => {
    const byHost = await t.app.request("http://evil.example/api/settings", json(body));
    const byOrigin = await t.app.request(
      `${BASE}/api/settings`,
      json(body, {
        headers: { "content-type": "application/json", origin: "https://evil.example" },
      }),
    );
    expect([byHost.status, byOrigin.status]).toEqual([403, 403]);
    expect(await (await t.app.request(`${BASE}/api/settings`)).json()).toEqual({
      revision: 0,
      projects: [],
      credentials: [],
      members: [],
      milestoneGroups: [],
    });
  });

  it.each(["http://127.0.0.1:9090", "http://localhost:1234", "http://127.0.0.1:8080"])(
    "%s は、どのポート番号でも通る",
    async (origin) => {
      const res = await t.app.request(`${origin}/api/settings`, { headers: { origin } });
      expect(res.status).toBe(200);
    },
  );
});
