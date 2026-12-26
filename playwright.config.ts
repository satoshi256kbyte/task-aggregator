// 土台の E2E(名前は `foundation/<内容>`。docs/品質.md)。ビルドしたサーバーを実プロセスで起動し、
// 空の一時フォルダーの DB で、画面の枠を確かめる。外部サービスへは通信しない。
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_PRESENT_TOKEN_NAME, E2E_PRESENT_TOKEN_VALUE } from "./test/e2e-web/env";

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
  // 1つのサーバーと DB を共有する。空の DB を前提にする土台の E2E を先に動かし、設定を書き換える E2E はそのあとにする
  projects: [
    {
      name: "foundation",
      testMatch: "foundation/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "scenarios",
      testIgnore: "foundation/**",
      dependencies: ["foundation"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node dist/server.mjs",
    url: `http://127.0.0.1:${String(port)}/healthz`,
    env: {
      PORT: String(port),
      BIND_HOST: "127.0.0.1",
      TASK_DB_PATH: join(dataDir, "app.db"),
      [E2E_PRESENT_TOKEN_NAME]: E2E_PRESENT_TOKEN_VALUE,
    },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
