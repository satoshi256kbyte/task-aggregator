// マイルストーンの組。1行に1組。画面に出す題と、サービスごとの元の名前(2つ以上)。
import type { MilestoneGroupRow } from "../../core/settings-messages";
import { IssueNote } from "./IssueNote";
import { describedBy } from "./issues";
import type { IssueLookup } from "./issues";

export interface MilestoneGroupsTableProps {
  rows: MilestoneGroupRow[];
  onChange: (rows: MilestoneGroupRow[]) => void;
  issue?: IssueLookup;
}

export function MilestoneGroupsTable({
  rows,
  onChange,
  issue = () => undefined,
}: MilestoneGroupsTableProps) {
  const setRow = (index: number, row: MilestoneGroupRow) => {
    onChange(rows.map((r, i) => (i === index ? row : r)));
  };

  return (
    <section aria-labelledby="milestone-groups-title">
      <h2 id="milestone-groups-title">マイルストーンの組</h2>
      <p>サービスごとに名前が違う同じマイルストーンを、1つの題にまとめます。</p>
      {rows.length === 0 && <p>マイルストーンの組は、まだありません。</p>}
      <ol class="milestone-group-rows">
        {rows.map((row, i) => {
          const number = String(i + 1);
          const at = `milestoneGroups[${String(i)}]`;
          return (
            <li key={i} class="milestone-group-row">
              <IssueNote issue={issue(at)} />
              <label>
                題
                <input
                  class="milestone-group-name"
                  value={row.name}
                  aria-label={`マイルストーンの組 ${number} の題`}
                  {...describedBy(issue(`${at}.name`))}
                  onInput={(e) => {
                    setRow(i, { ...row, name: e.currentTarget.value });
                  }}
                />
                <IssueNote issue={issue(`${at}.name`)} />
              </label>
              <fieldset {...describedBy(issue(`${at}.milestones`))}>
                <legend>元の名前</legend>
                <IssueNote issue={issue(`${at}.milestones`)} />
                <ol>
                  {row.milestones.map((milestone, j) => {
                    const where = `マイルストーンの組 ${number} の名前 ${String(j + 1)}`;
                    const milestoneAt = `${at}.milestones[${String(j)}]`;
                    return (
                      <li key={j} class="milestone-name-row">
                        <input
                          class="milestone-group-milestone"
                          value={milestone}
                          aria-label={where}
                          {...describedBy(issue(milestoneAt))}
                          onInput={(e) => {
                            const value = e.currentTarget.value;
                            setRow(i, {
                              ...row,
                              milestones: row.milestones.map((m, k) => (k === j ? value : m)),
                            });
                          }}
                        />
                        <IssueNote issue={issue(milestoneAt)} />
                        <button
                          type="button"
                          aria-label={`${where} を消す`}
                          onClick={() => {
                            setRow(i, {
                              ...row,
                              milestones: row.milestones.filter((_, k) => k !== j),
                            });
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
                  aria-label={`マイルストーンの組 ${number} に名前を足す`}
                  onClick={() => {
                    setRow(i, { ...row, milestones: [...row.milestones, ""] });
                  }}
                >
                  名前を足す
                </button>
              </fieldset>
              <button
                type="button"
                aria-label={`マイルストーンの組 ${number} を消す`}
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
        id="add-milestone-group"
        onClick={() => {
          onChange([...rows, { name: "", milestones: ["", ""] }]);
        }}
      >
        組を足す
      </button>
    </section>
  );
}
