// 一覧の列見出しによる並び替え。画面内の表示順だけを決め、通信と保存はしない。
import { topRank } from "./tags";
import type { TaskView } from "./messages";
import type { Task } from "./types";

export type ListSortColumn = "kind" | "title" | "source" | "status" | "assignee" | "start" | "due";
export type ListSortDirection = "ascending" | "descending";

export interface ListSort {
  column: ListSortColumn;
  direction: ListSortDirection;
}

const collator = new Intl.Collator("ja");
const SERVICE_ORDER: readonly Task["service"][] = ["backlog", "github", "gitlab"];
const KIND_ORDER: readonly Task["kind"][] = ["issue", "pull_request", "merge_request"];

function compareText(a: string, b: string): number {
  return collator.compare(a, b);
}

function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareNullableText(a: string, b: string): number {
  if (a === "" && b === "") return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  return compareText(a, b);
}

function compareNullable(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return compareText(a, b);
}

function compareKind<T extends Pick<TaskView, "service" | "kind">>(a: T, b: T): number {
  const service = SERVICE_ORDER.indexOf(a.service) - SERVICE_ORDER.indexOf(b.service);
  return service || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
}

function compareStatus<
  T extends Pick<TaskView, "id" | "kind" | "closed" | "status" | "due" | "review">,
>(a: T, b: T): number {
  const rank = topRank(a) - topRank(b);
  return rank || compareNullable(a.due, b.due) || compareId(a.id, b.id);
}

function primary<
  T extends Pick<
    TaskView,
    | "service"
    | "kind"
    | "title"
    | "sourceLabel"
    | "status"
    | "assigneeNames"
    | "start"
    | "due"
    | "id"
    | "closed"
    | "review"
  >,
>(a: T, b: T, column: ListSortColumn): number {
  switch (column) {
    case "kind":
      return compareKind(a, b);
    case "title":
      return compareNullableText(a.title, b.title);
    case "source":
      return compareNullableText(a.sourceLabel, b.sourceLabel);
    case "status":
      return compareStatus(a, b);
    case "assignee":
      return compareNullableText(a.assigneeNames.join("、"), b.assigneeNames.join("、"));
    case "start":
      return compareNullable(a.start, b.start);
    case "due":
      return compareNullable(a.due, b.due);
  }
}

/** 列の値を比較する。空欄は昇順・降順のどちらでも最後に残す。 */
export function compareListTasks<
  T extends Pick<
    TaskView,
    | "service"
    | "kind"
    | "title"
    | "sourceLabel"
    | "status"
    | "assigneeNames"
    | "start"
    | "due"
    | "id"
    | "closed"
    | "review"
  >,
>(a: T, b: T, sort: ListSort): number {
  const value = primary(a, b, sort.column);
  if (value === 0) return compareNullable(a.due, b.due) || compareId(a.id, b.id);
  const aEmpty =
    sort.column === "title"
      ? a.title === ""
      : sort.column === "source"
        ? a.sourceLabel === ""
        : sort.column === "assignee"
          ? a.assigneeNames.length === 0
          : sort.column === "start"
            ? a.start === null
            : sort.column === "due"
              ? a.due === null
              : false;
  const bEmpty =
    sort.column === "title"
      ? b.title === ""
      : sort.column === "source"
        ? b.sourceLabel === ""
        : sort.column === "assignee"
          ? b.assigneeNames.length === 0
          : sort.column === "start"
            ? b.start === null
            : sort.column === "due"
              ? b.due === null
              : false;
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1;
  return sort.direction === "ascending" ? value : -value;
}

/** 一覧の表示順を作る。指定なしは既存の未完了・期限順を使う。 */
export function sortListTasks<
  T extends Pick<
    TaskView,
    | "service"
    | "kind"
    | "title"
    | "sourceLabel"
    | "status"
    | "assigneeNames"
    | "start"
    | "due"
    | "id"
    | "closed"
    | "review"
  >,
>(tasks: readonly T[], sort: ListSort | null): T[] {
  if (sort === null) return [...tasks];
  return [...tasks].sort((a, b) => compareListTasks(a, b, sort));
}

/** 同じ列を押すたびに昇順、降順、既定順へ戻す。別の列は昇順から始める。 */
export function nextListSort(current: ListSort | null, column: ListSortColumn): ListSort | null {
  if (current?.column !== column) return { column, direction: "ascending" };
  if (current.direction === "ascending") return { column, direction: "descending" };
  return null;
}
