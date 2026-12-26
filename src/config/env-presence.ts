// 環境変数に値があるかを、保存済みの設定にある名前の分だけ調べる(docs/画面構成.md「設定の画面」、research R-08)。
// 名前は画面から受け取らない。値は返さない。純粋関数で、環境変数の map は呼び出し側が渡す。
import type {
  EnvPresenceResponse,
  SettingsDocument,
  ValidationErrorResponse,
} from "../core/messages";
import { tokenEnvNames } from "../core/token-names";

/** 1回に調べる名前の上限。超えたら、調べずに断る */
export const MAX_PRESENCE_NAMES = 200;

/** 割り当てのない取得元に使う、デフォルトの環境変数(docs/データ構造.md「credentials」) */
const DEFAULT_TOKEN_ENV = ["BACKLOG_API_KEY", "GITHUB_TOKEN", "GITLAB_TOKEN"] as const;

/** デフォルトの3つ、割り当ての `tokenEnv`、キーのある案件の `_<キー>` 付き。重ならない */
export function presenceNames(
  settings: Pick<SettingsDocument, "projects" | "credentials">,
): string[] {
  const credentials = [
    ...DEFAULT_TOKEN_ENV.map((tokenEnv) => ({ tokenEnv })),
    ...settings.credentials,
  ];
  return tokenEnvNames(credentials, settings.projects);
}

export type EnvPresenceResult =
  | { ok: true; value: EnvPresenceResponse }
  | { ok: false; errors: ValidationErrorResponse["errors"] };

export function envPresence(
  settings: Pick<SettingsDocument, "projects" | "credentials">,
  env: Readonly<Record<string, string | undefined>>,
): EnvPresenceResult {
  const names = presenceNames(settings);
  if (names.length > MAX_PRESENCE_NAMES)
    return { ok: false, errors: [{ path: "", code: "too-many" }] };
  return {
    ok: true,
    value: {
      entries: names.map((name) => {
        const value = env[name];
        return { name, present: value !== undefined && value !== "" };
      }),
    },
  };
}
