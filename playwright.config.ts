// 土台の E2E(名前は `foundation/<内容>`。docs/品質.md)。ビルドしたサーバーを実プロセスで起動し、
// 空の一時フォルダーの DB で、画面の枠を確かめる。外部サービスへは通信しない。
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import {
  APP_PORT,
  DATA_DIR_ENV,
  E2E_GITHUB_TOKEN,
  E2E_GITHUB_TOKEN_K,
  E2E_GITLAB_TOKEN,
  E2E_PRESENT_TOKEN_NAME,
  E2E_PRESENT_TOKEN_VALUE,
  FAKE_PORTS,
} from "./test/e2e-web/env";

const port = APP_PORT;
// テストのプロセスも同じ設定を読むので、最初に作ったフォルダーを環境変数で引き継ぐ。DB を直接見る E2E が使う
const dataDir = process.env[DATA_DIR_ENV] ?? mkdtempSync(join(tmpdir(), "tmt-e2e-web-"));
process.env[DATA_DIR_ENV] = dataDir;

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
  // PR に貼るスクリーンショット(CONTRIBUTING.md「画面を変える PR」)は、`pnpm run screenshots` のときだけ撮る。
  // 品質ゲートの E2E では動かさない
  projects: [
    ...(process.env["TMT_SCREENSHOTS"] === "1"
      ? [
          {
            name: "screenshots",
            testMatch: "screenshots/**/*.spec.ts",
            use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
          },
        ]
      : []),
    {
      name: "foundation",
      testMatch: "foundation/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "scenarios",
      testIgnore: ["foundation/**", "screenshots/**"],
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
      GITHUB_TOKEN: E2E_GITHUB_TOKEN,
      GITHUB_TOKEN_K: E2E_GITHUB_TOKEN_K,
      GITLAB_TOKEN: E2E_GITLAB_TOKEN,
      // 呼び先の上書き(docs/外部API.md)。GitHub と GitLab を、127.0.0.1 の偽のサーバーへ向ける
      GITHUB_API_BASE_URL: `http://127.0.0.1:${String(FAKE_PORTS.github)}`,
      GITHUB_GRAPHQL_URL: `http://127.0.0.1:${String(FAKE_PORTS.github)}/graphql`,
      GITLAB_API_BASE_URL: `http://127.0.0.1:${String(FAKE_PORTS.gitlab)}/api/v4`,
    },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
