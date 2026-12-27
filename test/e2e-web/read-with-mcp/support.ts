// MCP の E2E の共通の手順。SDK のクライアントで、起動したアプリの /mcp を呼ぶ(docs/品質.md「E2E」)。
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function connectMcp(baseURL: string | undefined): Promise<Client> {
  if (baseURL === undefined) throw new Error("baseURL がない");
  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", baseURL)));
  return client;
}

/** ツールを呼び、構造化した結果を返す。失敗(isError)なら、その結果も返す */
export async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ isError: boolean; value: Record<string, unknown> }> {
  const result = await client.callTool({ name, arguments: args });
  return {
    isError: result.isError === true,
    value: (result.structuredContent ?? {}) as Record<string, unknown>,
  };
}

export function titlesOf(value: Record<string, unknown>): string[] {
  return (value["tasks"] as { title: string }[]).map((task) => task.title);
}
