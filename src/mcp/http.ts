// MCP のトランスポート(docs/MCP.md「トランスポート」)。Streamable HTTP を、セッションを持たずに使う。
// 要求ごとにサーバーとトランスポートを作るので、要求をまたいで持つ状態はない。別のトランスポートを足すときは、この入口を足す。
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import type { McpReader } from "./reader";
import { createMcpServer } from "./server";

export function mcpRoutes(reader: McpReader): Hono {
  const routes = new Hono();
  routes.post("/", async (c) => {
    const server = createMcpServer(reader);
    // sessionIdGenerator を渡さないと、セッションを持たない
    const transport = new WebStandardStreamableHTTPServerTransport({
      // 読むだけで、サーバーから流す通知がないので、SSE ではなく JSON で返す
      enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await transport.close();
      await server.close();
    }
  });
  // GET(サーバーからの通知の流れ)と DELETE(セッションの終わり)は、セッションを持たないので受けない
  routes.all("/", () => new Response(null, { status: 405, headers: { allow: "POST" } }));
  return routes;
}
