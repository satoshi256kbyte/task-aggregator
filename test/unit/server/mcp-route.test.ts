import type { MiddlewareHandler } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp | undefined;
afterEach(() => {
  t?.close();
});

const ACCEPT = "application/json, text/event-stream";

function rpc(
  method: string,
  params: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) {
  return {
    method: "POST",
    headers: { "content-type": "application/json", accept: ACCEPT, ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  };
}

const INITIALIZE = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "test", version: "1.0.0" },
};

describe("/mcp(docs/MCP.md「トランスポート」)", () => {
  it("initialize と tools/list が通り、読み取りの4つのツールだけが返る", async () => {
    t = makeApp();
    const init = await t.app.request(`${BASE}/mcp`, rpc("initialize", INITIALIZE));
    expect(init.status).toBe(200);
    // セッションを持たない
    expect(init.headers.get("mcp-session-id")).toBeNull();
    const list = await t.app.request(`${BASE}/mcp`, rpc("tools/list"));
    expect(list.status).toBe(200);
    const body = (await list.json()) as { result: { tools: { name: string }[] } };
    expect(body.result.tools.map((tool) => tool.name).sort()).toEqual(
      ["get_source_status", "get_task", "list_projects", "list_tasks"].sort(),
    );
  });

  it("tools/call で、設定の案件を読む", async () => {
    t = makeApp();
    const put = await t.app.request(
      `${BASE}/api/settings`,
      json(
        {
          revision: 0,
          projects: [{ name: "案件A", sources: ["https://github.com/o/r"] }],
          credentials: [],
          members: [],
        },
        { method: "PUT" },
      ),
    );
    expect(put.status).toBe(200);
    const res = await t.app.request(
      `${BASE}/mcp`,
      rpc("tools/call", { name: "list_projects", arguments: {} }),
    );
    const body = (await res.json()) as {
      result: { structuredContent: { projects: { name: string }[] } };
    };
    expect(body.result.structuredContent.projects.map((p) => p.name)).toEqual(["案件A"]);
  });

  it("許していない Host と Origin は、/api と同じく 403 で断る", async () => {
    t = makeApp();
    const badHost = await t.app.request(
      "http://evil.example/mcp",
      rpc("tools/list", {}, { host: "evil.example" }),
    );
    expect(badHost.status).toBe(403);
    const badOrigin = await t.app.request(
      `${BASE}/mcp`,
      rpc("tools/list", {}, { origin: "http://evil.example" }),
    );
    expect(badOrigin.status).toBe(403);
  });

  it("application/json でない POST は 415 で断る", async () => {
    t = makeApp();
    const res = await t.app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: { "content-type": "text/plain", accept: ACCEPT },
      body: "{}",
    });
    expect(res.status).toBe(415);
  });

  it("セッションを持たないので、GET と DELETE は断る", async () => {
    t = makeApp();
    const get = await t.app.request(`${BASE}/mcp`, { headers: { accept: "text/event-stream" } });
    expect(get.status).toBe(405);
    // Content-Type のない DELETE は、手前の Content-Type の検査が 415 で断る。ルートまで届く形でも断ることを見る
    const del = await t.app.request(`${BASE}/mcp`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
    });
    expect(del.status).toBe(405);
  });

  it("認証スロットが断ると、/mcp も断られる", async () => {
    const denyAll: MiddlewareHandler = (c) => Promise.resolve(c.body(null, 401));
    t = makeApp({ auth: denyAll });
    const res = await t.app.request(`${BASE}/mcp`, rpc("tools/list"));
    expect(res.status).toBe(401);
  });
});
