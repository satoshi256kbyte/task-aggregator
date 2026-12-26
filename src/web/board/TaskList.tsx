// 課題の一覧(docs/画面構成.md「課題の画面」の「一覧」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import type { BoardTask } from "../../core/messages";
import { KIND_NAMES, SERVICE_NAMES } from "./labels";

export interface TaskListProps {
  tasks: readonly BoardTask[];
}

function Title({ task }: { task: BoardTask }) {
  // URL は、サーバーが検査した openUrl だけを使う。画面で URL を作らない(docs/セキュリティ.md)
  if (task.openUrl === undefined) return <span>{task.title}</span>;
  return (
    <a href={task.openUrl} target="_blank" rel="noopener noreferrer">
      {task.title}
    </a>
  );
}

export function TaskList({ tasks }: TaskListProps) {
  return (
    <table class="task-list">
      <caption>課題の一覧</caption>
      <thead>
        <tr>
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
        {tasks.map((task) => (
          <tr key={`${task.sourceKey}\n${task.id}`} class={task.closed ? "closed" : undefined}>
            <td>{`${SERVICE_NAMES[task.service]} ${KIND_NAMES[task.kind]}`}</td>
            <td>
              <Title task={task} />
            </td>
            <td>{task.sourceLabel}</td>
            <td>{task.status}</td>
            <td title={task.assigneeTip ?? undefined}>{task.assigneeNames.join("、")}</td>
            <td>{task.start ?? ""}</td>
            <td>{task.due ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
