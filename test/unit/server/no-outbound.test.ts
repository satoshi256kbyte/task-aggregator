import http from "node:http";
import https from "node:https";
import net from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../../../src/server/main";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

// 起動と画面の表示で、外向きの通信を起こさない(constitution III、FR-005、SC-005)。
// 通信する処理は、まだない。外向きの経路が増えたら、ここで気づく。
const mcp = (name: string, args: Record<string, unknown>): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  }),
});

let t: TestApp;
beforeEach(() => {
  t = makeApp();
});
afterEach(() => {
  t.close();
  vi.restoreAllMocks();
});

describe("外へ通信しない", () => {
  it("起動と、画面と API の読み出しの間に、外向きの呼び出しが1回も起きない", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const httpSpy = vi.spyOn(http, "request");
    const httpsSpy = vi.spyOn(https, "request");
    const connectSpy = vi.spyOn(net.Socket.prototype, "connect");

    const lines: string[] = [];
    const result = main({
      env: { TASK_DB_PATH: `${t.dir}/boot.db` },
      write: (line) => lines.push(line),
      listen: () => ({ close: () => Promise.resolve() }),
      webRoot: t.webRoot,
    });
    expect(result.ok).toBe(true);
    if (result.ok) await result.shutdown();

    for (const path of ["/", "/healthz", "/api/settings", "/somewhere"]) {
      await t.app.request(`${BASE}${path}`);
    }
    // MCP のツールも、控えを読むだけ(docs/MCP.md)
    for (const [name, args] of [
      ["list_projects", {}],
      ["list_tasks", { project: "A" }],
      ["get_task", { id: "x" }],
      ["get_source_status", { project: "A" }],
    ] as const) {
      await t.app.request(`${BASE}/mcp`, mcp(name, args));
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(httpSpy).not.toHaveBeenCalled();
    expect(httpsSpy).not.toHaveBeenCalled();
    expect(connectSpy).not.toHaveBeenCalled();
  });
});
