// 担当者の対応表。1行に1人。画面に出す名前と、サービスごとの担当者の表記(いくつでも)。
import type { MemberRow } from "../../core/settings-messages";
import { IssueNote } from "./IssueNote";
import { describedBy } from "./issues";
import type { IssueLookup } from "./issues";

export interface MembersTableProps {
  rows: MemberRow[];
  onChange: (rows: MemberRow[]) => void;
  issue?: IssueLookup;
}

export function MembersTable({ rows, onChange, issue = () => undefined }: MembersTableProps) {
  const setRow = (index: number, row: MemberRow) => {
    onChange(rows.map((r, i) => (i === index ? row : r)));
  };

  return (
    <section aria-labelledby="members-title">
      <h2 id="members-title">担当者の対応表</h2>
      <p>サービスごとに違う担当者の表記を、1つの名前にまとめます。</p>
      {rows.length === 0 && <p>対応表に、まだだれもいません。</p>}
      <ol class="member-rows">
        {rows.map((row, i) => {
          const number = String(i + 1);
          const at = `members[${String(i)}]`;
          return (
            <li key={i} class="member-row">
              <IssueNote issue={issue(at)} />
              <label>
                名前
                <input
                  class="member-name"
                  value={row.name}
                  aria-label={`担当者 ${number} の名前`}
                  {...describedBy(issue(`${at}.name`))}
                  onInput={(e) => {
                    setRow(i, { ...row, name: e.currentTarget.value });
                  }}
                />
                <IssueNote issue={issue(`${at}.name`)} />
              </label>
              <fieldset {...describedBy(issue(`${at}.accounts`))}>
                <legend>表記</legend>
                <IssueNote issue={issue(`${at}.accounts`)} />
                <ol>
                  {row.accounts.map((account, j) => {
                    const where = `担当者 ${number} の表記 ${String(j + 1)}`;
                    const accountAt = `${at}.accounts[${String(j)}]`;
                    return (
                      <li key={j} class="account-row">
                        <input
                          class="member-account"
                          value={account}
                          aria-label={where}
                          {...describedBy(issue(accountAt))}
                          onInput={(e) => {
                            const value = e.currentTarget.value;
                            setRow(i, {
                              ...row,
                              accounts: row.accounts.map((a, k) => (k === j ? value : a)),
                            });
                          }}
                        />
                        <IssueNote issue={issue(accountAt)} />
                        <button
                          type="button"
                          aria-label={`${where} を消す`}
                          onClick={() => {
                            setRow(i, { ...row, accounts: row.accounts.filter((_, k) => k !== j) });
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
                  aria-label={`担当者 ${number} に表記を足す`}
                  onClick={() => {
                    setRow(i, { ...row, accounts: [...row.accounts, ""] });
                  }}
                >
                  表記を足す
                </button>
              </fieldset>
              <button
                type="button"
                aria-label={`担当者 ${number} を消す`}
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
        id="add-member"
        onClick={() => {
          onChange([...rows, { name: "", accounts: [""] }]);
        }}
      >
        担当者を足す
      </button>
    </section>
  );
}
