// E2E のサーバーに渡す、ダミーのトークンの環境変数。値は作り物で、どこにも出てはいけない
export const E2E_PRESENT_TOKEN_NAME = "E2E_PRESENT_TOKEN";
export const E2E_PRESENT_TOKEN_VALUE = "e2e-dummy-token-value-0001";

// 別の作業ツリーの E2E と同じマシンで同時に動かすときに、待ち受けのポートを重ねないための起点。
// 偽の GitHub と GitLab は起点から決めた番号を使い、アプリと重ねない
export const PORT_BASE_ENV = "TMT_E2E_PORT_BASE";
const DEFAULT_PORT_BASE = 18080;

function portBase(): number {
  const raw = process.env[PORT_BASE_ENV];
  if (raw === undefined || raw === "") return DEFAULT_PORT_BASE;
  const base = Number(raw);
  // 偽のサーバーは起点 + 102 まで使う。特権のポートと、65535 を超える番号は断る
  if (!Number.isInteger(base) || base < 1024 || base > 65535 - 102) {
    throw new Error(`${PORT_BASE_ENV} は 1024 から ${String(65535 - 102)} の整数にしてください`);
  }
  return base;
}

/** E2E のアプリのサーバーの待ち受けポート */
export const APP_PORT = portBase();

/** 課題の画面の E2E が使う、偽の GitHub と GitLab の待ち受けポート */
export const FAKE_PORTS = { github: APP_PORT + 101, gitlab: APP_PORT + 102 } as const;

// 偽のサーバーに送られるはずの、作り物のトークン。キー K の案件は、`_K` 付きの名前の値を使う
export const E2E_GITHUB_TOKEN = "e2e-github-token-0001";
export const E2E_GITHUB_TOKEN_K = "e2e-github-token-for-k";
export const E2E_GITLAB_TOKEN = "e2e-gitlab-token-0001";

/** E2E のサーバーの DB のフォルダー。設定のファイルを読み込むたびに作り直さないよう、環境変数で引き継ぐ */
export const DATA_DIR_ENV = "TMT_E2E_WEB_DATA_DIR";
