// ログに出す前に、トークンの値を *** に置き換える(constitution I、docs/セキュリティ.md「ログに出さない」)。
const DEFAULT_TOKEN_ENV = ["BACKLOG_API_KEY", "GITHUB_TOKEN", "GITLAB_TOKEN"] as const;

type Env = Readonly<Record<string, string | undefined>>;

/** 既定の3つと、設定の `tokenEnv` の名前の環境変数から、値(空でないもの)を集める */
export function collectSecrets(env: Env, tokenEnvNames: readonly string[]): string[] {
  const names = new Set<string>([...DEFAULT_TOKEN_ENV, ...tokenEnvNames]);
  const values: string[] = [];
  for (const name of names) {
    const value = env[name];
    if (value !== undefined && value !== "") values.push(value);
  }
  return values;
}

/** 長い値を先に置き換える。ある値が、別の値の一部のときに、残りが漏れないため */
export function redact(text: string, secrets: readonly string[]): string {
  const ordered = secrets.filter((s) => s !== "").sort((a, b) => b.length - a.length);
  let result = text;
  for (const secret of ordered) result = result.split(secret).join("***");
  return result;
}

export interface Logger {
  info(message: string): void;
  error(message: string): void;
}

export interface LoggerOptions {
  env: Env;
  /** 設定の `credentials` の `tokenEnv` の名前。呼ぶたびに、いまの設定から返す */
  tokenEnvNames: () => readonly string[];
  write: (line: string) => void;
}

export function createLogger(options: LoggerOptions): Logger {
  const emit = (message: string): void => {
    options.write(redact(message, collectSecrets(options.env, options.tokenEnvNames())));
  };
  return { info: emit, error: emit };
}
