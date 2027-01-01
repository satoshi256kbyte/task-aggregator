import { describe, expect, it } from "vitest";
import type { Link } from "../../../src/core/links";
import type { BoardTask, SourceStatus } from "../../../src/core/messages";
import { filterTasks, linksFor, toMcpSource, toMcpTask } from "../../../src/mcp/tasks";

function task(id: string, over: Partial<BoardTask> = {}): BoardTask {
  return {
    id,
    kind: "issue",
    service: "github",
    title: `題名 ${id}`,
    status: "open",
    closed: false,
    parentId: null,
    start: null,
    due: null,
    closedAt: null,
    updatedAt: "2026-12-10T00:00:00Z",
    review: null,
    sourceKey: "github:github.com/o/r",
    sourceLabel: "o/r",
    assigneeNames: [],
    tags: [],
    milestones: [],
    assigneeTip: null,
    ...over,
  };
}

const TASKS = [
  task("1", { assigneeNames: ["山田 太郎"], tags: ["bug"], milestones: ["v1"] }),
  task("2", { assigneeNames: ["山田 太郎", "佐藤"], tags: ["UI"], closed: true, status: "closed" }),
  task("3", {
    service: "backlog",
    sourceKey: "backlog:b",
    assigneeNames: ["佐藤"],
    milestones: ["v2"],
    tags: ["ui"],
  }),
];
const ids = (tasks: readonly BoardTask[]) => tasks.map((t) => t.id);

describe("絞り込み(docs/MCP.md、設計 PR #98)", () => {
  it("何も指定しなければ全部を、並びのまま返す", () => {
    expect(ids(filterTasks(TASKS, {}))).toEqual(["1", "2", "3"]);
  });

  it("サービス、取得元、完了の有無で絞る", () => {
    expect(ids(filterTasks(TASKS, { service: "backlog" }))).toEqual(["3"]);
    expect(ids(filterTasks(TASKS, { source: "github:github.com/o/r" }))).toEqual(["1", "2"]);
    expect(ids(filterTasks(TASKS, { closed: false }))).toEqual(["1", "3"]);
    expect(ids(filterTasks(TASKS, { closed: true }))).toEqual(["2"]);
  });

  it("match の all はすべてに、any はどれかに当てはまるものを返し、省略と by-kind は同じ", () => {
    const filter = { assignees: ["山田 太郎"], tags: ["ui"] };
    expect(ids(filterTasks(TASKS, { ...filter, match: "all" }))).toEqual(["2"]);
    expect(ids(filterTasks(TASKS, { ...filter, match: "any" }))).toEqual(["1", "2", "3"]);
    expect(ids(filterTasks(TASKS, { ...filter, match: "by-kind" }))).toEqual(
      ids(filterTasks(TASKS, filter)),
    );
    // 同じ種類の指定を2つ入れたとき、all は2つとも持つもの
    expect(ids(filterTasks(TASKS, { tags: ["ui", "bug"], match: "all" }))).toEqual([]);
    expect(ids(filterTasks(TASKS, { match: "all" }))).toEqual(["1", "2", "3"]);
  });

  it("担当者、マイルストーン、タグは、検索ボックスと同じ決まりで当てはめる", () => {
    // 同じ種類はどれか、大文字と小文字は区別しない
    expect(ids(filterTasks(TASKS, { tags: ["ui", "BUG"] }))).toEqual(["1", "2", "3"]);
    // 違う種類はすべて
    expect(ids(filterTasks(TASKS, { assignees: ["山田 太郎"], tags: ["ui"] }))).toEqual(["2"]);
    expect(ids(filterTasks(TASKS, { milestones: ["v2"], assignees: ["山田 太郎"] }))).toEqual([]);
    // 空の配列は指定なしと同じ
    expect(ids(filterTasks(TASKS, { tags: [] }))).toEqual(["1", "2", "3"]);
  });
});

describe("MCP のタスクの形(research R4)", () => {
  it("assigneeTip を外し、開いてよい URL のクエリとフラグメントを外して url にする", () => {
    const out = toMcpTask(
      task("1", {
        assigneeTip: "taro(GitHub)、t-yamada(GitLab)",
        openUrl: "https://github.com/o/r/issues/1?token=abc#frag",
      }),
    );
    expect(out).not.toHaveProperty("assigneeTip");
    expect(out).not.toHaveProperty("openUrl");
    expect(out.url).toBe("https://github.com/o/r/issues/1");
    expect(JSON.stringify(out)).not.toContain("abc");
  });

  it("開いてよい URL がなければ url は null", () => {
    expect(toMcpTask(task("1")).url).toBeNull();
  });

  it("名寄せした担当者、タグ、マイルストーン、PR と MR の状態はそのまま入る", () => {
    const out = toMcpTask(
      task("1", {
        kind: "pull_request",
        assigneeNames: ["山田 太郎"],
        tags: ["bug"],
        milestones: ["v1"],
        review: { approval: "approved", ci: "success", conflict: false },
      }),
    );
    expect(out).toMatchObject({
      assigneeNames: ["山田 太郎"],
      tags: ["bug"],
      milestones: ["v1"],
      review: { approval: "approved", ci: "success", conflict: false },
    });
  });
});

describe("名寄せの選択肢は MCP に出さない", () => {
  it("元の表記を持つ assigneeChoices を、MCP のタスクに含めない", () => {
    const out = toMcpTask(
      task("1", { assigneeChoices: [{ displayName: "山田", spellings: ["secret-account"] }] }),
    );
    expect(JSON.stringify(out)).not.toContain("secret-account");
    expect(out).not.toHaveProperty("assigneeChoices");
  });
});

describe("つながりと取得元の状態", () => {
  const links: Link[] = [
    { issueId: "1", branchId: "9", strength: "body" },
    { issueId: "7", branchId: "8", strength: "comment" },
    { issueId: "6", branchId: "3", strength: "body" },
  ];

  it("つながりは、そのページの課題か PR に触れる組だけを返す", () => {
    expect(linksFor(links, [task("1"), task("3")])).toEqual([links[0], links[2]]);
    expect(linksFor(links, [])).toEqual([]);
  });

  it("取得元の状態は、取りきれたかを complete で返し、ないものは既定の値にする", () => {
    const source: SourceStatus = {
      sourceKey: "k",
      sourceLabel: "o/r",
      service: "github",
      fetchedAt: null,
      error: { kind: "auth", status: 401 },
      incomplete: true,
    };
    expect(toMcpSource(source)).toEqual({
      sourceKey: "k",
      label: "o/r",
      service: "github",
      fetchedAt: null,
      complete: false,
      error: { kind: "auth", status: 401 },
      comments: null,
      reviewFailed: false,
    });
    const complete: SourceStatus = {
      sourceKey: "k",
      sourceLabel: "o/r",
      service: "github",
      fetchedAt: "2026-12-10T00:00:00Z",
      error: null,
      comments: "partial",
      reviewFailed: true,
    };
    expect(toMcpSource(complete)).toMatchObject({
      complete: true,
      comments: "partial",
      reviewFailed: true,
    });
  });
});
