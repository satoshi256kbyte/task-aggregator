// 画面の下書きと、API の設定の形の変換。下書きの型は、設定の画面の既存の型(src/core/settings-messages.ts)を使う。
// src/config/settings-draft.ts の変換は node:os と node:path を引くので、ブラウザでは使わず、同じ決まりをここに書く
// (空の項目は省き、取得元の startField、dueField、csv は読み込んだ値のまま保つ)。検査はしない。検査はサーバーが行う。
import type {
  ApiCredential,
  ApiProject,
  ApiSourceObject,
  SettingsDocument,
} from "../../core/messages";
import type { SettingsDraft, SourceRow } from "../../core/settings-messages";

function sourceRow(source: string | ApiSourceObject): SourceRow {
  if (typeof source === "string") return { url: source, startField: "", dueField: "", csv: "" };
  return {
    url: source.url,
    startField: source.startField ?? "",
    dueField: source.dueField ?? "",
    csv: source.csv ?? "",
  };
}

export function toDraft(settings: SettingsDocument): SettingsDraft {
  return {
    projects: settings.projects.map((p) => ({
      ...(p.id === undefined ? {} : { id: p.id }),
      name: p.name,
      key: p.key ?? "",
      sources: p.sources.map(sourceRow),
    })),
    credentials: settings.credentials.map((c) => ({
      urlPrefix: c.urlPrefix,
      service: c.service ?? "",
      tokenEnv: c.tokenEnv,
    })),
    members: settings.members.map((m) => ({ name: m.name, accounts: [...m.accounts] })),
    milestoneGroups: settings.milestoneGroups.map((g) => ({
      name: g.name,
      milestones: [...g.milestones],
    })),
  };
}

function sourceValue(row: SourceRow): string | ApiSourceObject {
  if (row.startField === "" && row.dueField === "" && row.csv === "") return row.url;
  const out: ApiSourceObject = { url: row.url };
  if (row.startField !== "") out.startField = row.startField;
  if (row.dueField !== "") out.dueField = row.dueField;
  if (row.csv !== "") out.csv = row.csv;
  return out;
}

export function fromDraft(draft: SettingsDraft): SettingsDocument {
  return {
    projects: draft.projects.map((row): ApiProject => {
      const project: ApiProject = { name: row.name, sources: row.sources.map(sourceValue) };
      if (row.id !== undefined) project.id = row.id;
      if (row.key !== "") project.key = row.key;
      return project;
    }),
    credentials: draft.credentials.map((row): ApiCredential => {
      const credential: ApiCredential = { urlPrefix: row.urlPrefix, tokenEnv: row.tokenEnv };
      if (row.service === "backlog" || row.service === "github" || row.service === "gitlab") {
        credential.service = row.service;
      }
      return credential;
    }),
    members: draft.members.map((row) => ({ name: row.name, accounts: [...row.accounts] })),
    milestoneGroups: draft.milestoneGroups.map((row) => ({
      name: row.name,
      milestones: [...row.milestones],
    })),
  };
}

/** 保存していない変更があるか。保存する形にそろえてから比べる(空の項目の有無の違いは、変更にしない) */
export function isDirty(draft: SettingsDraft, saved: SettingsDraft): boolean {
  return JSON.stringify(fromDraft(draft)) !== JSON.stringify(fromDraft(saved));
}

export function emptySource(): SourceRow {
  return { url: "", startField: "", dueField: "", csv: "" };
}

/** 配列の i 番目と、隣(delta は -1 か 1)を入れ替えた新しい配列。端では、そのまま返す */
export function move<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= items.length) return [...items];
  const out = [...items];
  const a = out[index] as T;
  out[index] = out[to] as T;
  out[to] = a;
  return out;
}
