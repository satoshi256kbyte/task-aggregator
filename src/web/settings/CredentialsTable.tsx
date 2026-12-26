// トークンの割り当ての表。URL の頭、サービス(空でもよい)、環境変数の名前、値が「ある」か「ない」か。
// トークンの値を入れる欄はない。「ある」「ない」はサーバーが保存済みの設定から調べたものだけを出す。
import type { EnvPresenceResponse } from "../../core/messages";
import type { CredentialRow } from "../../core/settings-messages";

export interface CredentialsTableProps {
  rows: CredentialRow[];
  /** 保存済みの設定のキー(`_<キー>` 付きの名前を、行の下に並べる) */
  savedKeys: string[];
  /** 最後に読んだ「ある」「ない」。読めていなければ null */
  presence: EnvPresenceResponse | null;
  onChange: (rows: CredentialRow[]) => void;
}

const SERVICES: { value: string; label: string }[] = [
  { value: "", label: "(URL から決める)" },
  { value: "backlog", label: "Backlog" },
  { value: "github", label: "GitHub" },
  { value: "gitlab", label: "GitLab" },
];

function presenceText(presence: EnvPresenceResponse | null, name: string): string {
  const entry = presence?.entries.find((e) => e.name === name);
  if (entry === undefined) return "保存すると分かります";
  return entry.present ? "ある" : "ない";
}

export function CredentialsTable({ rows, savedKeys, presence, onChange }: CredentialsTableProps) {
  const setRow = (index: number, row: CredentialRow) => {
    onChange(rows.map((r, i) => (i === index ? row : r)));
  };
  const known = new Set(presence?.entries.map((e) => e.name) ?? []);
  const hasNewName =
    presence !== null && rows.some((row) => row.tokenEnv !== "" && !known.has(row.tokenEnv));

  return (
    <section aria-labelledby="credentials-title">
      <h2 id="credentials-title">トークンの割り当て</h2>
      <p>トークンの値は、この画面では入れません。コンテナを起動するときに、環境変数で渡します。</p>
      {hasNewName && (
        <p id="restart-note">
          新しい環境変数の名前を足したときは、その環境変数を渡して、コンテナを起動し直してください。
        </p>
      )}
      {rows.length === 0 && <p>割り当てがまだありません。</p>}
      <ol class="credential-rows">
        {rows.map((row, i) => {
          const number = String(i + 1);
          return (
            <li key={i} class="credential-row">
              <input
                class="credential-prefix"
                value={row.urlPrefix}
                aria-label={`割り当て ${number} の URL の頭`}
                onInput={(e) => {
                  setRow(i, { ...row, urlPrefix: e.currentTarget.value });
                }}
              />
              <select
                class="credential-service"
                value={row.service}
                aria-label={`割り当て ${number} のサービス`}
                onChange={(e) => {
                  setRow(i, { ...row, service: e.currentTarget.value });
                }}
              >
                {SERVICES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                class="credential-env"
                value={row.tokenEnv}
                aria-label={`割り当て ${number} の環境変数の名前`}
                onInput={(e) => {
                  setRow(i, { ...row, tokenEnv: e.currentTarget.value });
                }}
              />
              <span class="credential-presence" aria-label={`割り当て ${number} の環境変数の値`}>
                {row.tokenEnv === "" ? "" : presenceText(presence, row.tokenEnv)}
              </span>
              {row.tokenEnv !== "" && savedKeys.length > 0 && (
                <ul class="credential-keyed">
                  {savedKeys.map((key) => {
                    const name = `${row.tokenEnv}_${key}`;
                    return (
                      <li key={key}>
                        <span class="keyed-name">{name}</span>:{" "}
                        <span class="keyed-presence">{presenceText(presence, name)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button
                type="button"
                aria-label={`割り当て ${number} を消す`}
                onClick={() => {
                  onChange(rows.filter((_, k) => k !== i));
                }}
              >
                消す
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        id="add-credential"
        onClick={() => {
          onChange([...rows, { urlPrefix: "", service: "", tokenEnv: "" }]);
        }}
      >
        割り当てを足す
      </button>
    </section>
  );
}
