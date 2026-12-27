// いまの名寄せ(docs/画面構成.md「担当者の名寄せを見る」)。読むだけの一覧で、対応表を直すのは MembersTable。
// 表記は外から来た文字なので、Preact が文字として入れる(HTML として解釈しない)。
import type { Person } from "../../core/assignee";
import { SERVICE_NAMES } from "../board/labels";

export interface AssigneeListProps {
  /** 読み込み中は undefined、読めなければ null */
  people: Person[] | null | undefined;
}

export function AssigneeList({ people }: AssigneeListProps) {
  return (
    <section class="assignee-list" aria-labelledby="assignee-list-title">
      <h3 id="assignee-list-title">いまの名寄せ</h3>
      {people === undefined ? (
        <p>読み込んでいます。</p>
      ) : people === null ? (
        <p role="alert">名寄せの一覧を読めませんでした</p>
      ) : people.length === 0 ? (
        <p role="status">名寄せする担当者がいません</p>
      ) : (
        <ul>
          {people.map((person, index) => (
            // 同じ表示名の別人もいるので、並びの番号もキーに入れる
            <li key={`${String(index)}\u0000${person.displayName}`}>
              <span class="assignee-name">{person.displayName}</span>
              {person.auto && <span class="assignee-auto">自動でまとめた組</span>}
              <span class="assignee-spellings">
                {person.spellings
                  .map((s) => `${s.spelling}(${SERVICE_NAMES[s.service]})`)
                  .join("、")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
