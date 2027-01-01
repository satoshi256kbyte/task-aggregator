import { describe, expect, it } from "vitest";
import { listEntries } from "../../../src/core/list-tree";
import { sortListTasks } from "../../../src/core/list-sort";
import type { Link } from "../../../src/core/links";
import type { TaskView } from "../../../src/core/messages";

function task(id: string, kind: TaskView["kind"], over: Partial<TaskView> = {}): TaskView {
  return {
    id,
    kind,
    service: "github",
    title: id,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-01T00:00:00Z",
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    review: null,
    ...over,
  };
}

const child = (id: string, parentId: string | null, over: Partial<TaskView> = {}) =>
  task(id, "issue", { parentId, ...over });
const shape = (entries: ReturnType<typeof listEntries>) =>
  entries.map((entry) => `${String(entry.depth)}:${entry.task.id}`);

const link = (issueId: string, branchId: string, strength: Link["strength"] = "body"): Link => ({
  issueId,
  branchId,
  strength,
});

describe("listEntries", () => {
  it("課題の直下にPR/MRをID順で置く", () => {
    const entries = listEntries(
      [task("i1", "issue"), task("p2", "pull_request"), task("p1", "pull_request")],
      [link("i1", "p2"), link("i1", "p1", "comment")],
    );
    expect(entries.map((entry) => [entry.task.id, entry.depth, entry.strength])).toEqual([
      ["i1", 1, undefined],
      ["p1", 2, "comment"],
      ["p2", 2, "body"],
    ]);
  });

  it("複数の課題につながるPRは各課題の下に出し、平らな表示では重複しない", () => {
    const tasks = [task("i1", "issue"), task("i2", "issue"), task("p1", "pull_request")];
    const links = [link("i1", "p1"), link("i2", "p1")];
    expect(listEntries(tasks, links).map((entry) => entry.task.id)).toEqual([
      "i1",
      "p1",
      "i2",
      "p1",
    ]);
    expect(listEntries(tasks, links, true).map((entry) => entry.task.id)).toEqual([
      "i1",
      "i2",
      "p1",
    ]);
  });

  it("親課題が見えなければPRをトップレベルに残す", () => {
    const entries = listEntries([task("p1", "pull_request")], [link("missing", "p1")]);
    expect(entries).toEqual([{ task: task("p1", "pull_request"), depth: 1 }]);
  });
});

describe("listEntries: 親課題・子課題・PR/MR(parent-child/see-issue-tree)", () => {
  it("親課題、子課題、子課題につながったPR/MRを3階層で並べる。親の直接のPR/MRは子課題より先", () => {
    const tasks = [
      task("p1", "pull_request"),
      task("p2", "pull_request"),
      task("a", "issue"),
      child("b", "a"),
    ];
    const entries = listEntries(tasks, [link("b", "p1"), link("a", "p2")]);
    expect(shape(entries)).toEqual(["1:a", "2:p2", "2:b", "3:p1"]);
    expect(entries.map((entry) => entry.parentTaskId)).toEqual([undefined, "a", "a", "b"]);
  });

  it("子課題は入力の並びのまま、親の下に並ぶ。並び替えは最上位と同じ親の子課題に効く", () => {
    const tasks = [
      task("a", "issue", { title: "あ" }),
      child("c1", "a", { title: "い" }),
      child("c2", "a", { title: "う" }),
      task("z", "issue", { title: "え" }),
    ];
    const sorted = sortListTasks(tasks, { column: "title", direction: "descending" });
    expect(shape(listEntries(sorted, []))).toEqual(["1:z", "1:a", "2:c2", "2:c1"]);
  });

  it("親課題が入力にない子課題は最上位に出す", () => {
    expect(shape(listEntries([child("b", "missing")], []))).toEqual(["1:b"]);
  });

  it("サービスが違う親、自分自身を指す親は使わない", () => {
    const tasks = [
      task("a", "issue", { service: "backlog" }),
      child("b", "a"),
      child("self", "self"),
    ];
    expect(shape(listEntries(tasks, []))).toEqual(["1:a", "1:b", "1:self"]);
  });

  it("孫にあたる課題は最上位に置き、課題は捨てない", () => {
    const tasks = [task("a", "issue"), child("b", "a"), child("c", "b"), child("d", "c")];
    expect(shape(listEntries(tasks, []))).toEqual(["1:a", "2:b", "1:c", "1:d"]);
  });

  it("循環は、IDの辞書順で後ろにある子の親を外して切る。どの課題も出る", () => {
    const loop = [child("a", "b"), child("b", "a")];
    expect(shape(listEntries(loop, []))).toEqual(["1:b", "2:a"]);
    expect(shape(listEntries([...loop].reverse(), []))).toEqual(["1:b", "2:a"]);
    const triangle = [child("a", "c"), child("b", "a"), child("c", "b")];
    expect(
      listEntries(triangle, [])
        .map((entry) => entry.task.id)
        .sort(),
    ).toEqual(["a", "b", "c"]);
  });

  it("平らな表示では、親子関係も使わない", () => {
    const tasks = [task("a", "issue"), child("b", "a")];
    expect(shape(listEntries(tasks, [], true))).toEqual(["1:a", "1:b"]);
  });

  it("同じPRが親課題と子課題の両方につながるときは、それぞれの下に出す", () => {
    const tasks = [task("a", "issue"), child("b", "a"), task("p", "pull_request")];
    expect(shape(listEntries(tasks, [link("a", "p"), link("b", "p")]))).toEqual([
      "1:a",
      "2:p",
      "2:b",
      "3:p",
    ]);
  });
});

describe("listEntries: 子課題を隠す(parent-child/hide-children)", () => {
  const tasks = [
    task("a", "issue"),
    child("b", "a"),
    child("orphan", "missing"),
    child("c", "b"),
    task("pa", "pull_request"),
    task("pb", "pull_request"),
    task("pab", "pull_request"),
  ];
  const links = [link("a", "pa"), link("b", "pb"), link("a", "pab"), link("b", "pab")];

  it("子課題とその下のPR/MRを隠し、親課題の直接のPR/MRと、親が見えない子課題は残す", () => {
    expect(shape(listEntries(tasks, links, false, true))).toEqual([
      "1:a",
      "2:pa",
      "2:pab",
      "1:orphan",
      "1:c",
    ]);
  });

  it("隠さないときは、同じ入力に子課題とその下のPR/MRが出る", () => {
    expect(shape(listEntries(tasks, links))).toEqual([
      "1:a",
      "2:pa",
      "2:pab",
      "2:b",
      "3:pab",
      "3:pb",
      "1:orphan",
      "1:c",
    ]);
  });

  it("隠した子課題だけにつながるPR/MRは、最上位に出さず隠す", () => {
    const only = [task("a", "issue"), child("b", "a"), task("pb", "pull_request")];
    expect(shape(listEntries(only, [link("b", "pb")], false, true))).toEqual(["1:a"]);
  });
});
