// 案件の表。1行に1つの案件。名前、キー、取得元(URL、GitHub Projects の項目名、Backlog の CSV の場所)。
// 文字は Preact が文字として入れる。入力欄の値は、そのまま value に入れる。
import type { ProjectRow, SourceRow } from "../../core/settings-messages";
import { emptySource, move } from "./draft";
import { IssueNote } from "./IssueNote";
import { describedBy } from "./issues";
import type { IssueLookup } from "./issues";

export interface ProjectsTableProps {
  rows: ProjectRow[];
  onChange: (rows: ProjectRow[]) => void;
  /** 保存を断られた理由。場所(`projects[0].name` など)から引く */
  issue?: IssueLookup;
}

function replace<T>(items: readonly T[], index: number, value: T): T[] {
  return items.map((item, i) => (i === index ? value : item));
}

export function ProjectsTable({ rows, onChange, issue = () => undefined }: ProjectsTableProps) {
  const setRow = (index: number, row: ProjectRow) => {
    onChange(replace(rows, index, row));
  };
  const setSource = (index: number, sourceIndex: number, source: SourceRow) => {
    const row = rows[index];
    if (row !== undefined)
      setRow(index, { ...row, sources: replace(row.sources, sourceIndex, source) });
  };

  return (
    <section aria-labelledby="projects-title">
      <h2 id="projects-title">案件</h2>
      {rows.length === 0 && <p>案件がまだありません。</p>}
      <ol class="project-rows">
        {rows.map((row, i) => {
          const number = String(i + 1);
          const at = `projects[${String(i)}]`;
          return (
            <li key={i} class="project-row">
              <IssueNote issue={issue(at)} />
              <label>
                名前
                <input
                  class="project-name"
                  value={row.name}
                  aria-label={`案件 ${number} の名前`}
                  {...describedBy(issue(`${at}.name`))}
                  onInput={(e) => {
                    setRow(i, { ...row, name: e.currentTarget.value });
                  }}
                />
                <IssueNote issue={issue(`${at}.name`)} />
              </label>
              <label>
                キー
                <input
                  class="project-key"
                  value={row.key}
                  aria-label={`案件 ${number} のキー`}
                  {...describedBy(issue(`${at}.key`))}
                  onInput={(e) => {
                    setRow(i, { ...row, key: e.currentTarget.value });
                  }}
                />
                <IssueNote issue={issue(`${at}.key`)} />
              </label>
              <fieldset {...describedBy(issue(`${at}.sources`))}>
                <legend>取得元</legend>
                <IssueNote issue={issue(`${at}.sources`)} />
                <ol>
                  {row.sources.map((source, j) => {
                    const where = `案件 ${number} の取得元 ${String(j + 1)}`;
                    const sourceAt = `${at}.sources[${String(j)}]`;
                    return (
                      <li key={j} class="source-row">
                        <input
                          class="source-url"
                          value={source.url}
                          aria-label={`${where} の URL`}
                          {...describedBy(issue(sourceAt))}
                          onInput={(e) => {
                            setSource(i, j, { ...source, url: e.currentTarget.value });
                          }}
                        />
                        <input
                          class="source-start-field"
                          value={source.startField}
                          aria-label={`${where} の開始日の項目名(GitHub Projects)`}
                          onInput={(e) => {
                            setSource(i, j, { ...source, startField: e.currentTarget.value });
                          }}
                        />
                        <input
                          class="source-due-field"
                          value={source.dueField}
                          aria-label={`${where} の期限の項目名(GitHub Projects)`}
                          onInput={(e) => {
                            setSource(i, j, { ...source, dueField: e.currentTarget.value });
                          }}
                        />
                        <input
                          class="source-csv"
                          value={source.csv}
                          aria-label={`${where} の CSV の場所(Backlog)`}
                          {...describedBy(issue(`${sourceAt}.csv`))}
                          onInput={(e) => {
                            setSource(i, j, { ...source, csv: e.currentTarget.value });
                          }}
                        />
                        <IssueNote issue={issue(sourceAt)} />
                        <IssueNote issue={issue(`${sourceAt}.csv`)} />
                        <button
                          type="button"
                          aria-label={`${where} を消す`}
                          onClick={() => {
                            setRow(i, { ...row, sources: row.sources.filter((_, k) => k !== j) });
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
                  aria-label={`案件 ${number} に取得元を足す`}
                  onClick={() => {
                    setRow(i, { ...row, sources: [...row.sources, emptySource()] });
                  }}
                >
                  取得元を足す
                </button>
              </fieldset>
              <button
                type="button"
                aria-label={`案件 ${number} を上へ`}
                disabled={i === 0}
                onClick={() => {
                  onChange(move(rows, i, -1));
                }}
              >
                上へ
              </button>
              <button
                type="button"
                aria-label={`案件 ${number} を下へ`}
                disabled={i === rows.length - 1}
                onClick={() => {
                  onChange(move(rows, i, 1));
                }}
              >
                下へ
              </button>
              <button
                type="button"
                aria-label={`案件 ${number} を消す`}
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
        id="add-project"
        onClick={() => {
          onChange([...rows, { name: "", key: "", sources: [emptySource()] }]);
        }}
      >
        案件を足す
      </button>
    </section>
  );
}
