import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import {
  hostOriginGuard,
  isAllowedHost,
  isAllowedOrigin,
  jsonOnlyGuard,
} from "../../../src/server/guard";

function app(): Hono {
  const a = new Hono();
  a.use("*", hostOriginGuard);
  a.use("*", jsonOnlyGuard);
  a.all("*", (c) => c.text("ok"));
  return a;
}

describe("isAllowedHost", () => {
  it.each([
    "127.0.0.1",
    "127.0.0.1:8080",
    "127.0.0.1:9090",
    "localhost",
    "LOCALHOST:3000",
    "localhost:1",
  ])("%s は通る", (host) => {
    expect(isAllowedHost(host)).toBe(true);
  });

  it.each([
    undefined,
    "",
    "evil.example",
    "evil.example:8080",
    "127.0.0.1.evil.example",
    "evil127.0.0.1",
    "[::1]",
    "[::1]:8080",
    "127.0.0.1:",
    "127.0.0.1:123456",
    "127.0.0.1@evil.example",
    "localhost evil",
  ])("%s は断る", (host) => {
    expect(isAllowedHost(host)).toBe(false);
  });
});

describe("isAllowedOrigin", () => {
  it.each(["http://127.0.0.1:8080", "http://localhost", "http://localhost:3000"])(
    "%s は通る",
    (o) => {
      expect(isAllowedOrigin(o)).toBe(true);
    },
  );

  it.each([
    "null",
    "",
    "https://evil.example",
    "http://evil.example",
    "https://127.0.0.1",
    "not a url",
  ])("%s は断る", (o) => {
    expect(isAllowedOrigin(o)).toBe(false);
  });
});

describe("ガード", () => {
  const get = (headers: Record<string, string>, url = "http://127.0.0.1:8080/x") =>
    app().request(url, { headers });

  it("許可リストにない Host は 403。本文に要求の値を入れない", async () => {
    const res = await get({ host: "evil.example" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
  });

  it("Host のヘッダーがなければ、URL のホストを見る", async () => {
    expect((await app().request("http://evil.example/x")).status).toBe(403);
    expect((await app().request("http://localhost:1234/x")).status).toBe(200);
  });

  it("許可リストにない Origin は 403、Origin がなければ通る", async () => {
    expect((await get({ host: "127.0.0.1:8080", origin: "https://evil.example" })).status).toBe(
      403,
    );
    expect((await get({ host: "127.0.0.1:8080", origin: "null" })).status).toBe(403);
    expect((await get({ host: "127.0.0.1:8080", origin: "http://127.0.0.1:9090" })).status).toBe(
      200,
    );
    expect((await get({ host: "127.0.0.1:8080" })).status).toBe(200);
  });

  it("POST と PUT は、application/json だけ。違えば 415", async () => {
    const send = (method: string, type?: string) =>
      app().request("http://127.0.0.1:8080/x", {
        method,
        headers: type === undefined ? {} : { "content-type": type },
        ...(method === "GET" ? {} : { body: "{}" }),
      });
    for (const method of ["POST", "PUT"]) {
      const res = await send(method, "text/plain");
      expect(res.status).toBe(415);
      expect(await res.json()).toEqual({ error: "unsupported-media-type" });
      expect((await send(method, "application/x-www-form-urlencoded")).status).toBe(415);
      expect((await send(method)).status).toBe(415);
      expect((await send(method, "application/json")).status).toBe(200);
      expect((await send(method, "Application/JSON; charset=utf-8")).status).toBe(200);
    }
    expect((await send("DELETE")).status).toBe(415);
    expect((await send("GET")).status).toBe(200);
  });

  it("Host の断りは、Content-Type の断りより先", async () => {
    const res = await app().request("http://evil.example/x", { method: "PUT", body: "x" });
    expect(res.status).toBe(403);
  });
});
