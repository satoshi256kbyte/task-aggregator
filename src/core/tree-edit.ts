// 案件の木からの編集(docs/機能-案件の木の編集.md)。読み込んだ案件の一覧に、1つの操作を当てた結果を返す純粋な関数。
// 案件は名前で探す。保存は呼び出し側(画面)が行う。
import type { ApiProject, ApiSourceObject } from "./messages";

export interface SourceForm {
  url: string;
  startField: string;
  dueField: string;
  csv: string;
}

export const EMPTY_SOURCE_FORM: SourceForm = { url: "", startField: "", dueField: "", csv: "" };

export type TreeEdit =
  | { kind: "add-project"; name: string; key: string; source: SourceForm }
  | { kind: "edit-project"; project: string; name: string; key: string }
  | { kind: "add-source"; project: string; source: SourceForm }
  | { kind: "edit-source"; project: string; position: number; source: SourceForm }
  | { kind: "delete-source"; project: string; position: number }
  | { kind: "delete-project"; project: string };

/** 入力の項目ごとの、保存の検査が返す場所(`projects[1].name` の形) */
export interface FieldPaths {
  name?: string;
  key?: string;
  url?: string;
  csv?: string;
}

export type EditResult =
  | { kind: "ok"; projects: ApiProject[]; paths: FieldPaths }
  | { kind: "gone"; what: "project" | "source" }
  /** 案件の最後の1つの取得元は、外せない */
  | { kind: "last-source" };

/** 空の項目は省く。設定の画面と同じ決まり */
export function sourceOf(form: SourceForm): string | ApiSourceObject {
  if (form.startField === "" && form.dueField === "" && form.csv === "") return form.url;
  const out: ApiSourceObject = { url: form.url };
  if (form.startField !== "") out.startField = form.startField;
  if (form.dueField !== "") out.dueField = form.dueField;
  if (form.csv !== "") out.csv = form.csv;
  return out;
}

/** 設定の取得元を、入力の項目にする */
export function formOf(source: string | ApiSourceObject): SourceForm {
  if (typeof source === "string") return { ...EMPTY_SOURCE_FORM, url: source };
  return {
    url: source.url,
    startField: source.startField ?? "",
    dueField: source.dueField ?? "",
    csv: source.csv ?? "",
  };
}

function withKey(project: ApiProject, name: string, key: string): ApiProject {
  const next: ApiProject = { ...project, name };
  if (key === "") delete next.key;
  else next.key = key;
  return next;
}

export function applyTreeEdit(projects: readonly ApiProject[], edit: TreeEdit): EditResult {
  if (edit.kind === "add-project") {
    const at = `projects[${String(projects.length)}]`;
    const added = withKey(
      { name: edit.name, sources: [sourceOf(edit.source)] },
      edit.name,
      edit.key,
    );
    return {
      kind: "ok",
      projects: [...projects, added],
      paths: {
        name: `${at}.name`,
        key: `${at}.key`,
        url: `${at}.sources[0]`,
        csv: `${at}.sources[0].csv`,
      },
    };
  }
  const index = projects.findIndex((project) => project.name === edit.project);
  const target = projects[index];
  if (target === undefined) return { kind: "gone", what: "project" };
  const at = `projects[${String(index)}]`;
  const replace = (next: ApiProject): ApiProject[] =>
    projects.map((project, i) => (i === index ? next : project));

  switch (edit.kind) {
    case "edit-project":
      return {
        kind: "ok",
        projects: replace(withKey(target, edit.name, edit.key)),
        paths: { name: `${at}.name`, key: `${at}.key` },
      };
    case "add-source": {
      const sourceAt = `${at}.sources[${String(target.sources.length)}]`;
      return {
        kind: "ok",
        projects: replace({ ...target, sources: [...target.sources, sourceOf(edit.source)] }),
        paths: { url: sourceAt, csv: `${sourceAt}.csv` },
      };
    }
    case "edit-source": {
      if (target.sources[edit.position] === undefined) return { kind: "gone", what: "source" };
      const sourceAt = `${at}.sources[${String(edit.position)}]`;
      return {
        kind: "ok",
        projects: replace({
          ...target,
          sources: target.sources.map((source, i) =>
            i === edit.position ? sourceOf(edit.source) : source,
          ),
        }),
        paths: { url: sourceAt, csv: `${sourceAt}.csv` },
      };
    }
    case "delete-source":
      if (target.sources[edit.position] === undefined) return { kind: "gone", what: "source" };
      if (target.sources.length === 1) return { kind: "last-source" };
      return {
        kind: "ok",
        projects: replace({
          ...target,
          sources: target.sources.filter((_, i) => i !== edit.position),
        }),
        paths: {},
      };
    case "delete-project":
      return { kind: "ok", projects: projects.filter((_, i) => i !== index), paths: {} };
  }
}
