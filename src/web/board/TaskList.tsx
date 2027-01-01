// 課題の一覧(docs/画面構成.md「課題の画面」の「一覧」)。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useEffect, useRef } from "preact/hooks";
import type { BoardTask } from "../../core/messages";
import type { ListEntry } from "../../core/list-tree";
import type { ListSort, ListSortColumn } from "../../core/list-sort";
import { statusLabel } from "./labels";
import { AssigneeNames, MilestoneNames, choosingMilestones } from "./AssigneeNames";
import type { NameMatchingControl } from "./AssigneeNames";
import { TaskIcons } from "./TaskIcons";
import { PullTags } from "./PullTags";

export function rowKey(task: BoardTask): string {
  return task.id;
}

export interface TaskListProps {
  entries: readonly ListEntry<BoardTask>[];
  selected: ReadonlySet<string>;
  sort: ListSort | null;
  onSort: (column: ListSortColumn) => void;
  onToggle: (key: string) => void;
  onToggleAll: (select: boolean) => void;
  onCopy: (task: BoardTask) => void;
  /** 名寄せ中だけ渡す。担当列の名前が選択のボタンになる */
  nameMatching?: NameMatchingControl;
}

function Title({ task }: { task: BoardTask }) {
  if (task.openUrl === undefined) return <span class="task-title">{task.title}</span>;
  return (
    <a class="task-title" href={task.openUrl} target="_blank" rel="noopener noreferrer">
      {task.title}
    </a>
  );
}

function SortHeader({
  label,
  column,
  sort,
  onSort,
}: {
  label: string;
  column: ListSortColumn;
  sort: ListSort | null;
  onSort: (column: ListSortColumn) => void;
}) {
  const active = sort?.column === column;
  const direction = active ? sort.direction : null;
  return (
    <th scope="col" aria-sort={direction ?? "none"}>
      <button
        type="button"
        class="sort-header"
        aria-label={`${label}を${direction === "ascending" ? "降順" : direction === "descending" ? "既定順" : "昇順"}に並べる`}
        onClick={() => {
          onSort(column);
        }}
      >
        {label}
        {direction === "ascending" ? " ▲" : direction === "descending" ? " ▼" : ""}
      </button>
    </th>
  );
}

export function TaskList({
  entries,
  selected,
  sort,
  onSort,
  onToggle,
  onToggleAll,
  onCopy,
  nameMatching,
}: TaskListProps) {
  const visibleKeys = [...new Set(entries.map((entry) => rowKey(entry.task)))];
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
          <SortHeader label="種類" column="kind" sort={sort} onSort={onSort} />
          <SortHeader label="タスク" column="title" sort={sort} onSort={onSort} />
          <SortHeader label="取得元" column="source" sort={sort} onSort={onSort} />
          <SortHeader label="状態" column="status" sort={sort} onSort={onSort} />
          <SortHeader label="担当" column="assignee" sort={sort} onSort={onSort} />
          <SortHeader label="開始日" column="start" sort={sort} onSort={onSort} />
          <SortHeader label="期限" column="due" sort={sort} onSort={onSort} />
        </tr>
      </thead>
      <tbody>
        {entries.map((entry, index) => {
          const task = entry.task;
          const key = rowKey(task);
          const child = entry.depth > 1;
          return (
            <tr
              key={`${key}:${String(entry.depth)}:${String(index)}`}
              class={`${task.closed ? "closed " : ""}${child ? `task-list-child depth-${String(Math.min(entry.depth, 3))}` : ""}`}
              aria-level={entry.depth}
            >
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
                {child && (
                  <span class="task-child-mark" aria-hidden="true">
                    └
                  </span>
                )}
                <TaskIcons task={task} />
              </td>
              <td>
                <div class="task-title-line">
                  <Title task={task} />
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
                {choosingMilestones(task, nameMatching) && (
                  <div class="task-milestones">
                    <MilestoneNames task={task} matching={nameMatching} />
                  </div>
                )}
                <PullTags task={task} />
                {child && entry.task.kind !== "issue" && entry.strength === "comment" && (
                  <span class="task-relationship-strength">コメントで言及</span>
                )}
              </td>
              <td>{task.sourceLabel}</td>
              <td>{statusLabel(task)}</td>
              <td title={task.assigneeTip ?? undefined}>
                <AssigneeNames task={task} matching={nameMatching} />
              </td>
              <td>{task.start ?? ""}</td>
              <td>{task.due ?? ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
