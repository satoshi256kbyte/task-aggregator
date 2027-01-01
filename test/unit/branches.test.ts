import { describe, expect, it } from "vitest";
import { ganttEntries } from "../../src/core/branches";
import type { Link } from "../../src/core/links";
import type { TaskView } from "../../src/core/messages";
import type { ViewFilter } from "../../src/core/view-state";

function view(
  id: string,
  kind: TaskView["kind"],
  service: TaskView["service"] = "github",
  closed = false,
  parentId: string | null = null,
): TaskView {
  return {
    id,
    kind,
    service,
    title: id,
    status: "open",
    closed,
    parentId,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: `${service}:s`,
    sourceLabel: "s",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    review: null,
  };
}

const all: ViewFilter = { services: ["backlog", "github", "gitlab"], sourceKey: null };
const link = (issueId: string, branchId: string): Link => ({ issueId, branchId, strength: "body" });
const shape = (entries: ReturnType<typeof ganttEntries>["entries"]) =>
  entries.map((e) => `${e.kind}:${e.task.id}`);

describe("ganttEntries", () => {
  it("課題のすぐ下に、枝を id の昇順で並べる", () => {
    const tasks = [
      view("i1", "issue"),
      view("i2", "issue"),
      view("p3", "pull_request"),
      view("p2", "pull_request"),
    ];
    const { entries, unlinked } = ganttEntries(tasks, [link("i1", "p3"), link("i1", "p2")], all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p2", "branch:p3", "issue:i2"]);
    expect(unlinked).toBe(0);
  });

  it("枝が3つ以上でも、入力の順番によらず id の昇順になる", () => {
    const tasks = [
      view("i1", "issue"),
      view("p2", "pull_request"),
      view("p1", "pull_request"),
      view("p3", "pull_request"),
    ];
    const links = [link("i1", "p2"), link("i1", "p3"), link("i1", "p1")];
    const { entries } = ganttEntries(tasks, links, all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p1", "branch:p2", "branch:p3"]);
  });

  it("完了した PR は枝に出ず、ほかの PR と MR の数に入る", () => {
    const tasks = [view("i1", "issue"), view("p1", "pull_request", "github", true)];
    const result = ganttEntries(tasks, [link("i1", "p1")], all);
    expect(shape(result.entries)).toEqual(["issue:i1"]);
    expect(result.unlinked).toBe(1);
  });

  it("同じ PR は、つながった複数の課題の下に出る", () => {
    const tasks = [view("i1", "issue"), view("i2", "issue"), view("p1", "pull_request")];
    const { entries, unlinked } = ganttEntries(tasks, [link("i1", "p1"), link("i2", "p1")], all);
    expect(shape(entries)).toEqual(["issue:i1", "branch:p1", "issue:i2", "branch:p1"]);
    expect(unlinked).toBe(0);
  });

  it("課題が隠れたら枝も隠れ、別の見える課題の下には出る", () => {
    const tasks = [
      view("b1", "issue", "backlog"),
      view("i2", "issue", "gitlab"),
      view("p1", "pull_request"),
    ];
    const links = [link("b1", "p1"), link("i2", "p1")];
    const hidden = ganttEntries(tasks, links, { services: ["github", "gitlab"], sourceKey: null });
    expect(shape(hidden.entries)).toEqual(["issue:i2", "branch:p1"]);
    const none = ganttEntries(tasks, [link("b1", "p1")], {
      services: ["github", "gitlab"],
      sourceKey: null,
    });
    expect(shape(none.entries)).toEqual(["issue:i2"]);
    expect(none.unlinked).toBe(1);
  });

  it("PR のサービスの印を外すと枝が隠れ、数にも入らない", () => {
    const tasks = [view("i1", "issue", "gitlab"), view("p1", "pull_request", "github")];
    const result = ganttEntries(tasks, [link("i1", "p1")], {
      services: ["gitlab"],
      sourceKey: null,
    });
    expect(shape(result.entries)).toEqual(["issue:i1"]);
    expect(result.unlinked).toBe(0);
  });

  it("枝にならない PR と MR を数える。課題が0件でも数える", () => {
    const tasks = [view("p1", "pull_request"), view("m1", "merge_request", "gitlab")];
    const result = ganttEntries(tasks, [], all);
    expect(result.entries).toEqual([]);
    expect(result.unlinked).toBe(2);
  });
});

describe("ganttEntries: 親課題と子課題(parent-child/see-issue-tree)", () => {
  const tasks = [
    view("a", "issue"),
    view("b", "issue", "github", false, "a"),
    view("p1", "pull_request"),
    view("p2", "pull_request"),
    view("z", "issue"),
  ];
  const links = [link("a", "p1"), link("b", "p2")];

  it("一覧と同じ木の順で、親課題、親の枝、子課題、子課題の枝を並べ、深さを持つ", () => {
    const { entries } = ganttEntries(tasks, links, all);
    expect(shape(entries)).toEqual(["issue:a", "branch:p1", "issue:b", "branch:p2", "issue:z"]);
    expect(entries.map((e) => e.depth)).toEqual([1, 2, 2, 3, 1]);
  });

  it("子課題を隠すと、子課題とその枝を隠す。隠した枝は、ほかの PR と MR の数に入れない", () => {
    const result = ganttEntries(tasks, links, all, true);
    expect(shape(result.entries)).toEqual(["issue:a", "branch:p1", "issue:z"]);
    expect(result.unlinked).toBe(0);
  });

  it("親課題が絞り込みで見えない子課題は最上位に出し、子課題を隠しても残す", () => {
    const filtered = ganttEntries(tasks, links, { services: ["github"], sourceKey: "none" });
    expect(filtered.entries).toEqual([]);
    const only = [tasks[1] as TaskView, tasks[2] as TaskView, tasks[3] as TaskView];
    const result = ganttEntries(only, links, all, true);
    expect(shape(result.entries)).toEqual(["issue:b", "branch:p2"]);
    expect(result.entries.map((e) => e.depth)).toEqual([1, 2]);
    expect(result.unlinked).toBe(1);
  });

  it("親子関係が循環していても、すべての課題が出る", () => {
    const loop = [
      view("a", "issue", "github", false, "b"),
      view("b", "issue", "github", false, "a"),
    ];
    expect(shape(ganttEntries(loop, [], all).entries).sort()).toEqual(["issue:a", "issue:b"]);
  });
});
