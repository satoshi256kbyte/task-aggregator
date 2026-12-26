// E2E のサーバーに渡す、ダミーのトークンの環境変数。値は作り物で、どこにも出てはいけない
export const E2E_PRESENT_TOKEN_NAME = "E2E_PRESENT_TOKEN";
export const E2E_PRESENT_TOKEN_VALUE = "e2e-dummy-token-value-0001";

// 課題の画面の E2E が使う、偽の GitHub と GitLab の待ち受けポート。アプリ(18080)とは重ねない
export const FAKE_PORTS = { github: 18181, gitlab: 18182 } as const;

// 偽のサーバーに送られるはずの、作り物のトークン。キー K の案件は、`_K` 付きの名前の値を使う
export const E2E_GITHUB_TOKEN = "e2e-github-token-0001";
export const E2E_GITHUB_TOKEN_K = "e2e-github-token-for-k";
export const E2E_GITLAB_TOKEN = "e2e-gitlab-token-0001";

/** E2E のサーバーの DB のフォルダー。設定のファイルを読み込むたびに作り直さないよう、環境変数で引き継ぐ */
export const DATA_DIR_ENV = "TMT_E2E_WEB_DATA_DIR";
