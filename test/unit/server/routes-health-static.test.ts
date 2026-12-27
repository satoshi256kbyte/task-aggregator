import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp;
beforeEach(() => {
  t = makeApp();
});
afterEach(() => {
  t.close();
});

describe("/healthz", () => {
  it("200 で、本文がない", async () => {
    const res = await t.app.request(`${BASE}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(res.headers.get("content-security-policy")).toBeNull();
  });

  it("許可リストにない Host でも 200(ガードの対象にしない)", async () => {
    const res = await t.app.request("http://evil.example/healthz", {
      headers: { origin: "https://evil.example" },
    });
    expect(res.status).toBe(200);
  });
});

describe("画面の静的ファイル", () => {
  it("/ は index.html。長く持たせない", async () => {
    const res = await t.app.request(`${BASE}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("<title>shell</title>");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; " +
        "img-src 'self'; connect-src 'self'",
    );
  });

  it("ファイルのない GET は index.html を返し、画面の枠が見つからないことを出す", async () => {
    const res = await t.app.request(`${BASE}/nothing/here`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<title>shell</title>");
    expect(res.headers.get("content-security-policy")).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'none'; " +
        "img-src 'self'; connect-src 'self'",
    );
  });

  it("/assets のファイルは、長く持たせる", async () => {
    const res = await t.app.request(`${BASE}/assets/app-abc123.js`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("console.log(1)");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("content-security-policy")).toBeNull();
  });

  it("/assets でファイルがなければ 404(HTML を返さない)", async () => {
    const res = await t.app.request(`${BASE}/assets/missing.js`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not-found" });
  });

  it("知らない /api は 404 の JSON", async () => {
    const res = await t.app.request(`${BASE}/api/x`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not-found" });
    expect(res.headers.get("content-security-policy")).toBeNull();
  });

  it("GET 以外で、知らない経路は 404", async () => {
    const res = await t.app.request(`${BASE}/something`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(404);
  });

  it("予期しない失敗は 500 の JSON で、文は返さず、ログにはトークンの値を出さない", async () => {
    t.close();
    t = makeApp({ env: { GITHUB_TOKEN: "gh-secret-value" } });
    t.db.close();
    const res = await t.app.request(`${BASE}/api/settings`);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "internal-error" });
    expect(t.lines.length).toBeGreaterThan(0);
    expect(t.lines.join("\n")).not.toContain("gh-secret-value");
  });
});
