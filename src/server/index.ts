// 起動の入口。論理は main.ts に置き、ここは実際の listen と信号だけを結ぶ(テストは main.ts を直接呼ぶ)。
import { serve } from "@hono/node-server";
import { main } from "./main";

const result = main({
  env: process.env,
  write: (line) => {
    console.log(line);
  },
  listen: (app, { port, hostname }) => {
    const server = serve({ fetch: app.fetch, port, hostname });
    return {
      close: () =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error === undefined) resolve();
            else reject(error);
          });
        }),
    };
  },
});

if (!result.ok) {
  process.exit(result.exitCode);
} else {
  const stop = (): void => {
    void result.shutdown().then((code) => process.exit(code));
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
