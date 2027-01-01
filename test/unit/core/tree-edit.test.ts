import { describe, expect, it } from "vitest";
import type { ApiProject } from "../../../src/core/messages";
import { EMPTY_SOURCE_FORM, applyTreeEdit, formOf, sourceOf } from "../../../src/core/tree-edit";

const projects: ApiProject[] = [
  { id: 1, name: "A", key: "KA", sources: ["https://github.com/org/a", "https://gitlab.com/g/p"] },
  { id: 2, name: "B", sources: ["https://github.com/org/b"] },
];
const form = { ...EMPTY_SOURCE_FORM, url: "https://github.com/org/new" };

describe("applyTreeEdit", () => {
  it("案件を足すと、最後に入り、検査の場所を返す", () => {
    const r = applyTreeEdit(projects, { kind: "add-project", name: "C", key: "", source: form });
    expect(r).toEqual({
      kind: "ok",
      projects: [...projects, { name: "C", sources: ["https://github.com/org/new"] }],
      paths: {
        name: "projects[2].name",
        key: "projects[2].key",
        url: "projects[2].sources[0]",
        csv: "projects[2].sources[0].csv",
      },
    });
  });

  it("案件のキーを付ける、外す。id、取得元、並びは変わらない", () => {
    const set = applyTreeEdit(projects, {
      kind: "edit-project",
      project: "B",
      name: "B2",
      key: "K",
    });
    expect(set).toMatchObject({
      kind: "ok",
      projects: [
        projects[0],
        { id: 2, name: "B2", key: "K", sources: ["https://github.com/org/b"] },
      ],
      paths: { name: "projects[1].name", key: "projects[1].key" },
    });
    const unset = applyTreeEdit(projects, {
      kind: "edit-project",
      project: "A",
      name: "A",
      key: "",
    });
    expect(unset.kind === "ok" && unset.projects[0]).toEqual({
      id: 1,
      name: "A",
      sources: projects[0]?.sources,
    });
  });

  it("取得元を足すと、案件の最後に入る", () => {
    const r = applyTreeEdit(projects, {
      kind: "add-source",
      project: "A",
      source: { ...form, csv: "/c/x.csv" },
    });
    expect(r.kind === "ok" && r.projects[0]?.sources.at(-1)).toEqual({
      url: "https://github.com/org/new",
      csv: "/c/x.csv",
    });
    expect(r.kind === "ok" && r.paths).toEqual({
      url: "projects[0].sources[2]",
      csv: "projects[0].sources[2].csv",
    });
  });

  it("取得元を直す、外す", () => {
    const edited = applyTreeEdit(projects, {
      kind: "edit-source",
      project: "A",
      position: 1,
      source: form,
    });
    expect(edited.kind === "ok" && edited.projects[0]?.sources).toEqual([
      "https://github.com/org/a",
      "https://github.com/org/new",
    ]);
    const removed = applyTreeEdit(projects, { kind: "delete-source", project: "A", position: 0 });
    expect(removed.kind === "ok" && removed.projects[0]?.sources).toEqual([
      "https://gitlab.com/g/p",
    ]);
  });

  it("最後の1つの取得元は外せない", () => {
    expect(applyTreeEdit(projects, { kind: "delete-source", project: "B", position: 0 })).toEqual({
      kind: "last-source",
    });
  });

  it("案件を消すと、その行だけがなくなる", () => {
    const r = applyTreeEdit(projects, { kind: "delete-project", project: "A" });
    expect(r.kind === "ok" && r.projects).toEqual([projects[1]]);
  });

  it("外で消えた案件や取得元は、gone", () => {
    expect(applyTreeEdit(projects, { kind: "delete-project", project: "Z" })).toEqual({
      kind: "gone",
      what: "project",
    });
    expect(applyTreeEdit(projects, { kind: "add-source", project: "Z", source: form })).toEqual({
      kind: "gone",
      what: "project",
    });
    expect(
      applyTreeEdit(projects, { kind: "edit-source", project: "A", position: 5, source: form }),
    ).toEqual({ kind: "gone", what: "source" });
    expect(applyTreeEdit(projects, { kind: "delete-source", project: "A", position: 5 })).toEqual({
      kind: "gone",
      what: "source",
    });
  });

  it("取得元の項目は、空のものを省いて設定の形にし、戻せる", () => {
    expect(sourceOf(form)).toBe("https://github.com/org/new");
    const full = {
      url: "https://github.com/orgs/o/projects/1",
      startField: "開始",
      dueField: "期限",
      csv: "",
    };
    expect(sourceOf(full)).toEqual({ url: full.url, startField: "開始", dueField: "期限" });
    expect(formOf(sourceOf(full))).toEqual(full);
    expect(formOf("https://github.com/org/a")).toEqual({
      ...EMPTY_SOURCE_FORM,
      url: "https://github.com/org/a",
    });
  });
});
