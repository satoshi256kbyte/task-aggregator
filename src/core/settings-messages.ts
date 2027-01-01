// 設定の画面の下書きの行と、検査の結果の型(docs/画面構成.md「設定の画面」)。
// 設定の値、URL のクエリ、ユーザー情報は、検査の結果にも入れない(FR-011)。
export interface SourceRow {
  url: string;
  /** 空文字は「なし」 */
  startField: string;
  dueField: string;
  /** Backlog の CSV の場所。空文字は「なし」 */
  csv: string;
}

export interface ProjectRow {
  /** 保存済みの案件の `id`。新しい行にはない */
  id?: number;
  name: string;
  /** 空文字は「なし」 */
  key: string;
  sources: SourceRow[];
}

export interface CredentialRow {
  urlPrefix: string;
  /** 空文字、backlog、github、gitlab のどれか。ほかの文字は検査で断る */
  service: string;
  tokenEnv: string;
}

export interface MemberRow {
  name: string;
  accounts: string[];
}

export interface MilestoneGroupRow {
  name: string;
  milestones: string[];
}

export interface SettingsDraft {
  projects: ProjectRow[];
  credentials: CredentialRow[];
  members: MemberRow[];
  milestoneGroups: MilestoneGroupRow[];
}

export type SettingsName = keyof SettingsDraft;

export type IssueKind =
  | "shape"
  | "id-duplicate"
  | "id-unknown"
  | "name-length"
  | "name-duplicate"
  | "key-format"
  | "key-duplicate"
  | "sources-empty"
  | "url-shape"
  | "service-required"
  | "csv-place"
  | "service-unknown"
  | "prefix-format"
  | "prefix-duplicate"
  | "env-format"
  | "accounts-empty"
  | "account-blank"
  | "milestones-short"
  | "milestone-duplicate";

export interface SettingsIssue {
  /** `projects[1].sources[0]` の形。添字は0から */
  path: string;
  kind: IssueKind;
}

/** 受け取る値の上限(research R-06) */
export const MAX_ROWS = 1000;
export const MAX_ITEMS = 1000;
export const MAX_STRING = 4096;
