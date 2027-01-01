// 課題の担当者の名前。名寄せ中だけ、名前ごとに選択のボタンにする(docs/画面構成.md「課題の画面」)。
// ガントと一覧が同じ意味で選べるよう、ここに1つだけ置く。文字は Preact が文字として入れる(HTML として解釈しない)。
import { Fragment } from "preact";
import type { AssigneeChoice } from "../../core/assignee";
import type { BoardTask } from "../../core/messages";
import { choiceKey } from "../../core/name-matching";

/** 名寄せの種類。担当者はガントと一覧の担当、マイルストーンはガントの題名の横と一覧の題名の下で選ぶ */
export type MatchingKind = "assignee" | "milestone";

/** 名寄せ中の選択。渡さなければ通常の表示 */
export interface NameMatchingControl {
  /** 選ぶ名前の種類。省くと担当者 */
  kind?: MatchingKind;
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
  if (
    matching === undefined ||
    (matching.kind ?? "assignee") !== "assignee" ||
    choices.length === 0
  )
    return <>{task.assigneeNames.join("、")}</>;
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

/** マイルストーンの組の題に置き換えた名前。名寄せでマイルストーンを選ぶときだけ、名前ごとに選択のボタンにする */
export function MilestoneNames({
  task,
  matching,
}: {
  task: BoardTask;
  matching: NameMatchingControl;
}) {
  const choices = task.milestoneChoices ?? [];
  return (
    <>
      {choices.map((choice, index) => (
        <Fragment key={choiceKey(choice)}>
          {index > 0 && <span aria-hidden="true">、</span>}
          <button
            type="button"
            class="name-choice"
            aria-pressed={matching.selected.has(choiceKey(choice))}
            aria-label={`「${task.title}」のマイルストーン「${choice.displayName}」を選ぶ`}
            title={choice.spellings.length >= 2 ? choice.spellings.join("、") : undefined}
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

/** マイルストーンを選ぶ名寄せ中か。選べるマイルストーンがある課題だけ true */
export function choosingMilestones(
  task: BoardTask,
  matching: NameMatchingControl | undefined,
): matching is NameMatchingControl {
  return matching?.kind === "milestone" && (task.milestoneChoices ?? []).length > 0;
}
