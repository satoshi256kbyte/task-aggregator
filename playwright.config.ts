// 土台の E2E(名前は `foundation/<内容>`。docs/品質.md)。ビルドしたサーバーを実プロセスで起動し、
// 空の一時フォルダーの DB で、画面の枠を確かめる。外部サービスへは通信しない。
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const port = 18080;
const dataDir = mkdtempSync(join(tmpdir(), "tmt-e2e-web-"));

export default defineConfig({
  testDir: "test/e2e-web",
  testMatch: "**/*.spec.ts",
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${String(port)}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node dist/server.mjs",
    url: `http://127.0.0.1:${String(port)}/healthz`,
    env: {
      PORT: String(port),
      BIND_HOST: "127.0.0.1",
      TASK_DB_PATH: join(dataDir, "app.db"),
    },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
