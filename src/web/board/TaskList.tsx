// 課題の一覧(docs/画面構成.md「課題の画面」の「一覧」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useEffect, useRef } from "preact/hooks";
import type { Link } from "../../core/links";
import type { BoardTask } from "../../core/messages";
import { listRelationships } from "../../core/branches";
import { statusLabel } from "./labels";
import { TaskIcons } from "./TaskIcons";
import { PullTags } from "./PullTags";

/**
 * 一覧の行と選択のキーは、タスクの `id`(docs/画面構成.md)。同じ id は、サーバーが1件にまとめて送る。
 * 取得元のキーを混ぜないのは、描き直しでまとめた先の取得元が変わっても、選択が外れないようにするため
 */
export function rowKey(task: BoardTask): string {
  return task.id;
}

export interface TaskListProps {
  tasks: readonly BoardTask[];
  links: readonly Link[];
  selected: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onToggleAll: (select: boolean) => void;
  onCopy: (task: BoardTask) => void;
}

function Title({ task }: { task: BoardTask }) {
  // URL は、サーバーが検査した openUrl だけを使う。画面で URL を作らない(docs/セキュリティ.md)
  if (task.openUrl === undefined) return <span class="task-title">{task.title}</span>;
  return (
    <a class="task-title" href={task.openUrl} target="_blank" rel="noopener noreferrer">
      {task.title}
    </a>
  );
}

function Relationship({ task }: { task: BoardTask }) {
  // 関係の相手も、サーバーが検査した openUrl があるときだけ外部リンクにする
  if (task.openUrl === undefined) return <span class="task-relationship-title">{task.title}</span>;
  return (
    <a
      class="task-relationship-title"
      href={task.openUrl}
      target="_blank"
      rel="noopener noreferrer"
    >
      {task.title}
    </a>
  );
}

export function TaskList({ tasks, links, selected, onToggle, onToggleAll, onCopy }: TaskListProps) {
  const relationships = listRelationships(tasks, links);
  const visibleKeys = tasks.map(rowKey);
  const selectedCount = visibleKeys.filter((key) => selected.has(key)).length;
  const allSelected = visibleKeys.length > 0 && selectedCount === visibleKeys.length;
  const partiallySelected = selectedCount > 0 && !allSelected;
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current !== null) selectAllRef.current.indeterminate = partiallySelected;
  }, [partiallySelected]);

  return (
    <table class="task-list">
      <caption>課題の一覧</caption>
      <thead>
        <tr>
          <th scope="col">
            <label>
              <span class="visually-hidden">選ぶ</span>
              <input
                ref={selectAllRef}
                type="checkbox"
                aria-label="見えている課題をすべて選ぶ"
                aria-checked={partiallySelected ? "mixed" : allSelected ? "true" : "false"}
                checked={allSelected}
                disabled={visibleKeys.length === 0}
                onChange={() => {
                  onToggleAll(!allSelected);
                }}
              />
            </label>
          </th>
          <th scope="col">種類</th>
          <th scope="col">タスク</th>
          <th scope="col">取得元</th>
          <th scope="col">状態</th>
          <th scope="col">担当</th>
          <th scope="col">開始日</th>
          <th scope="col">期限</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => {
          const key = rowKey(task);
          const related = relationships.get(key) ?? [];
          return (
            <tr key={key} class={task.closed ? "closed" : undefined}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`「${task.title}」を選ぶ`}
                  checked={selected.has(key)}
                  onChange={() => {
                    onToggle(key);
                  }}
                />
              </td>
              <td class="task-icons">
                <TaskIcons task={task} />
              </td>
              <td>
                <div class="task-title-line">
                  <Title task={task} />
                  {/* 元のページを開けない課題には、リンクのコピーを出さない */}
                  {task.openUrl !== undefined && (
                    <button
                      type="button"
                      class="copy-link"
                      title={`「${task.title}」のリンクをコピー`}
                      aria-label={`「${task.title}」のリンクをコピー`}
                      onClick={() => {
                        onCopy(task);
                      }}
                    >
                      ⧉
                    </button>
                  )}
                </div>
                <PullTags task={task} />
                {related.length > 0 && (
                  <div class="task-relationships" aria-label="つながった課題とPR/MR">
                    {related.map((entry) => (
                      <div
                        class="task-relationship"
                        key={`${entry.relatedTask.id}:${entry.strength}`}
                        title={entry.strength === "comment" ? "コメントで言及" : undefined}
                      >
                        <span class="task-relationship-mark" aria-hidden="true">
                          └
                        </span>
                        <Relationship task={entry.relatedTask} />
                        {entry.strength === "comment" && (
                          <span class="task-relationship-strength">コメントで言及</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </td>
              <td>{task.sourceLabel}</td>
              <td>{statusLabel(task)}</td>
              <td title={task.assigneeTip ?? undefined}>{task.assigneeNames.join("、")}</td>
              <td>{task.start ?? ""}</td>
              <td>{task.due ?? ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
