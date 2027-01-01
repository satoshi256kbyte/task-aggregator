// 課題の担当者の名前。名寄せ中だけ、名前ごとに選択のボタンにする(docs/画面構成.md「課題の画面」)。
// ガントと一覧が同じ意味で選べるよう、ここに1つだけ置く。文字は Preact が文字として入れる(HTML として解釈しない)。
import { Fragment } from "preact";
import type { AssigneeChoice } from "../../core/assignee";
import type { BoardTask } from "../../core/messages";
import { choiceKey } from "../../core/name-matching";

/** 名寄せ中の選択。渡さなければ通常の表示 */
export interface NameMatchingControl {
  /** 選んだ選択肢の `choiceKey` */
  selected: ReadonlySet<string>;
  onToggle: (choice: AssigneeChoice) => void;
}

export function AssigneeNames({
  task,
  matching,
}: {
  task: BoardTask;
  matching?: NameMatchingControl | undefined;
}) {
  const choices = task.assigneeChoices ?? [];
  if (matching === undefined || choices.length === 0) return <>{task.assigneeNames.join("、")}</>;
  return (
    <>
      {choices.map((choice, index) => (
        <Fragment key={choiceKey(choice)}>
          {index > 0 && <span aria-hidden="true">、</span>}
          <button
            type="button"
            class="name-choice"
            aria-pressed={matching.selected.has(choiceKey(choice))}
            aria-label={`「${task.title}」の担当者「${choice.displayName}」を選ぶ`}
            onClick={() => {
              matching.onToggle(choice);
            }}
          >
            {choice.displayName}
          </button>
        </Fragment>
      ))}
    </>
  );
}
