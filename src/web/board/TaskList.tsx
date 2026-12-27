// 課題の一覧(docs/画面構成.md「課題の画面」の「一覧」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import type { BoardTask } from "../../core/messages";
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
  selected: ReadonlySet<string>;
  onToggle: (key: string) => void;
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

export function TaskList({ tasks, selected, onToggle, onCopy }: TaskListProps) {
  return (
    <table class="task-list">
      <caption>課題の一覧</caption>
      <thead>
        <tr>
          <th scope="col">選ぶ</th>
          <th scope="col">種類</th>
          <th scope="col">タスク</th>
          <th scope="col">取得元</th>
          <th scope="col">状態</th>
          <th scope="col">担当</th>
          <th scope="col">開始日</th>
          <th scope="col">期限</th>
          <th scope="col">リンク</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => {
          const key = rowKey(task);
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
                <Title task={task} />
                <PullTags task={task} />
              </td>
              <td>{task.sourceLabel}</td>
              <td>{statusLabel(task)}</td>
              <td title={task.assigneeTip ?? undefined}>{task.assigneeNames.join("、")}</td>
              <td>{task.start ?? ""}</td>
              <td>{task.due ?? ""}</td>
              <td>
                {/* 元のページを開けない課題には、リンクのコピーを出さない */}
                {task.openUrl !== undefined && (
                  <button
                    type="button"
                    class="copy-link"
                    aria-label={`「${task.title}」のリンクをコピー`}
                    onClick={() => {
                      onCopy(task);
                    }}
                  >
                    コピー
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
