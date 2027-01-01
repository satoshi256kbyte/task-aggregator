// 画面とサーバーがやり取りする型。ここだけに書き、画面とサーバーの両方が使う。
import type { AssigneeChoice, Person } from "./assignee";
import type { Keyword, MatchMode } from "./search";
import type { SourceErrorKind } from "./errors";
import type { Link } from "./links";
import type { FailureReason, FileState, UploadErrorCode } from "./csv-import";
import type { Service, Task } from "./types";

/** 版が違う控えを捨てたときの通知(FR-015、docs/全体構成.md) */
export const CACHE_SHAPE_CHANGED = "保存した内容の形が変わりました。全部取り直してください";

/** PR と MR の状態を読めなかった取得元の、エラー行の文。取得元の表示名だけで作る(FR-012) */
export function reviewFailedNote(sourceLabel: string): string {
  return `${sourceLabel}: 一部の PR と MR の状態を読めていません(「不明」と出ています)。もう一度更新を押してください`;
}

export type ViewScope =
  | { kind: "project" }
  | { kind: "service"; service: Service }
  | { kind: "source"; sourceKey: string };

/** Webview へ送るタスク。url、元の担当の表記、参照(refs、commentRefs)は含めない。review は札のために含める(FR-009、research R-05) */
export type TaskView = Omit<Task, "url" | "assignees" | "refs" | "commentRefs"> & {
  sourceKey: string;
  sourceLabel: string;
  /** 名寄せ後の担当者名。元の並びの順で、同じ名前は1つ。担当なしは空 */
  assigneeNames: string[];
  /** 自動でまとめた組だけ。元の表記とサービス。担当者が複数なら「、」でつなぐ */
  assigneeTip: string | null;
  /**
   * 名寄せのために選べる担当者。`assigneeNames` と同じ順で、表示名ごとに元の表記を持つ。MCP には出さない(docs/MCP.md)。
   * shortcut: 任意にしてあるのは、既存の画面のテストの課題を書き換えないため。サーバーは必ず付ける
   */
  assigneeChoices?: AssigneeChoice[];
  /**
   * 名寄せのために選べるマイルストーン。`milestones`(組の題に置き換えたあと)と同じ順。組のときの `spellings` が、元の名前の全部。MCP には出さない。
   * shortcut: `assigneeChoices` と同じ理由で任意にしてある
   */
  milestoneChoices?: AssigneeChoice[];
};

/** コメントを取りきれなかった印。メモリの中だけで持ち、控えには入れない(research R-05) */
export type CommentStatus = "partial" | "failed" | "rateLimited";

export interface SourceStatus {
  sourceKey: string;
  sourceLabel: string;
  service: Service;
  /** 一度も取っていなければ null */
  fetchedAt: string | null;
  /** 失敗の種類と HTTP の状態の番号だけ。URL と例外の文は持たない(FR-014) */
  error: {
    kind: SourceErrorKind;
    status?: number;
    envNames?: string[];
    waitMinutes?: number;
  } | null;
  /** ページの上限に届いて取りきれていない(FR-016)。未設定は取りきれている */
  incomplete?: boolean;
  /** 取りきれていない理由が残り 0 で、戻るまでの分が分かるとき(FR-006)。1〜1,440 */
  incompleteWaitMinutes?: number;
  /** コメントを取りきれていない(FR-006、FR-007)。未設定は取りきれている */
  comments?: CommentStatus;
  /** PR と MR の状態を読めなかった取得元がある。Webview へ送るだけで、控えには入れない(設計 PR #41)。未設定は false */
  reviewFailed?: boolean;
}

export interface StateMessage {
  type: "state";
  projectName: string;
  scope: ViewScope;
  tasks: TaskView[];
  sources: SourceStatus[];
  /** 課題と PR、MR のつながり。絞る前の全部。参照(refs、commentRefs)は送らない(FR-017) */
  links: Link[];
  refreshing: boolean;
  /** 案件の一覧から開いた回数。開き直すたびに増え、画面はサービスの印などの見せ方を作り直す */
  openSeq?: number;
}

// --- ブラウザの画面とサーバーの間の HTTP API(docs/画面構成.md、docs/データ構造.md) ---

export type ApiService = "backlog" | "github" | "gitlab";

export interface ApiSourceObject {
  url: string;
  startField?: string;
  dueField?: string;
  csv?: string;
}

export interface ApiProject {
  /** 案件の `projects.id`。`GET` は必ず返し、`PUT` は任意。`id` のある行は更新、ない行は新しい案件(docs/データ構造.md「設定の保存と案件の `id`」) */
  id?: number;
  name: string;
  key?: string;
  sources: (string | ApiSourceObject)[];
}

export interface ApiCredential {
  urlPrefix: string;
  service?: ApiService;
  tokenEnv: string;
}

export interface ApiMember {
  name: string;
  accounts: string[];
}

export interface ApiMilestoneGroup {
  name: string;
  milestones: string[];
}

/** 4つの設定。`GET /api/settings` と `PUT /api/settings` が運ぶ形から `revision` を除いたもの */
export interface SettingsDocument {
  projects: ApiProject[];
  credentials: ApiCredential[];
  members: ApiMember[];
  milestoneGroups: ApiMilestoneGroup[];
}

/** `GET` の応答と、`PUT` の 200 の本文 */
export interface SettingsResponse extends SettingsDocument {
  revision: number;
}

/** `revision` は、読んだときの値 */
export type SettingsPutRequest = SettingsResponse;

/** 409 の本文。保存しない。中身の検査もしない */
export interface ConflictResponse {
  revision: number;
}

export interface ValidationIssue {
  /** 受け取った値の中の場所。`projects[1].sources[0]` の形(添字は0から)。入力した文字列は入れない */
  path: string;
  /** 検査が返す間違いの種類の名前(`key-duplicate`、`url-shape` など。`IssueKind`) */
  code: string;
}

/** 422 の本文。検査で落ちたもの全部 */
export interface ValidationErrorResponse {
  errors: ValidationIssue[];
}

/** 404 と 500 の本文。要求の値は入れない。403、413、415 は本文を空にする */
export interface ErrorResponse {
  error: "not-found" | "internal-error";
}

/** `GET /api/env-presence` の 200 の本文。値は入らない */
/** `GET /api/assignees` の応答。対応表の人、自動の組、決まらない人の順(docs/画面構成.md「担当者の名寄せを見る」) */
export interface AssigneesResponse {
  people: Person[];
}

export interface EnvPresenceResponse {
  entries: { name: string; present: boolean }[];
}

// --- 課題の画面の HTTP API(docs/画面構成.md「HTTP API」、specs/013-web-task-board/data-model.md) ---

/** ナビゲーションの取得元の行。名前はサーバーが作り、画面は作り直さない */
export interface NavSource {
  key: string;
  label: string;
  /** ツールチップに出す URL。クエリと末尾を外したもの */
  url: string;
  /** 前回の取得が失敗したか */
  failed: boolean;
  /** 設定の案件の `sources` の中の位置(0から)。木から取得元を直す、消すときに、設定の行を探す */
  position?: number;
}

export interface SavedSearchSummary {
  id: number;
  name: string;
  /** 保存したときの組み合わせ方。開いたときに画面の組み合わせ方にする */
  match: MatchMode;
  keywords: Keyword[];
}

export interface NavService {
  service: Service;
  sources: NavSource[];
}

export interface NavProject {
  name: string;
  /** 案件の取得元にあるサービスだけ。Backlog、GitHub、GitLab の順 */
  services: NavService[];
  /** 案件ごとの保存条件。作成順 */
  savedSearches?: SavedSearchSummary[];
}

/** 全案件の取り直しで対象になる取得元の数。CSV のパスは含めない */
export interface RefetchSummary {
  api: Record<Service, number>;
  csv: number;
}

/** `GET /api/stale-tasks` の応答(docs/画面構成.md「HTTP API」)。控えの単位ごとの対象の件数 */
export interface StaleTasksResponse {
  days: number;
  sources: {
    /** 取得元の控えのキー */
    sourceKey: string;
    /** 控えが案件のキーで分かれているときだけ、案件の名前 */
    projectName?: string;
    label: string;
    count: number;
  }[];
  total: number;
  /** 控え全体の課題の件数 */
  cacheTotal: number;
}

/** `POST /api/stale-tasks/delete` の本文 */
export interface StaleTasksDeleteRequest {
  days: number;
  /** 確かめた合計の件数 */
  expected: number;
}

export interface StaleTasksDeleteResponse {
  deleted: number;
  remaining: number;
}

/** 確かめたあとに件数が変わったとき(`changed`)と、更新中(`busy`)の 409 の本文。何も消していない */
export type StaleTasksConflict =
  { error: "changed"; current: StaleTasksResponse } | { error: "busy" };

/** 範囲のクエリのない `GET /api/state` の応答 */
export interface NavResponse {
  projects: NavProject[];
  /** 取得元が1つもない案件の名前 */
  missingConnections: string[];
  /** この起動でマイグレーションが控えを作り直したか。真なら、全部取り直すよう伝える(docs/画面構成.md) */
  cacheRebuilt: boolean;
  /** 確認ダイアログに表示する、重複除去後の取り直し対象 */
  refetch: RefetchSummary;
  /**
   * CSV の取り込みの、ナビゲーションに出す分(docs/画面構成.md「CSV の取り込みの操作」)。
   * shortcut: 任意にしてあるのは、既存の画面のテストの応答を書き換えないため。サーバーは必ず付ける
   */
  csvImport?: CsvImportSummary;
}

/** CSV の取り込みの、ナビゲーション用の様子 */
export interface CsvImportSummary {
  running: boolean;
  done: number;
  total: number;
  waiting: number;
}

/** 更新の様子(docs/画面構成.md「更新の様子の中身」) */
export interface RefreshStatus {
  running: boolean;
  /** 終わった取得元の数と、その回の取得元の数。更新中でないときは、前の回の数 */
  done: number;
  total: number;
  /** 控えの課題が変わるたびに 1 増える数 */
  generation: number;
  /** 前の回が終わった時刻(ISO 8601)。一度も終わっていなければ null */
  finishedAt: string | null;
  /** 前の回で失敗した取得元のキーと、理由の種類 */
  failed: { sourceKey: string; kind: SourceErrorKind }[];
}

/** 画面へ送るタスク。元の課題を開いてよいときだけ `openUrl` を持つ */
export type BoardTask = TaskView & { openUrl?: string };

/** 範囲のクエリのある `GET /api/state` の応答 */
export interface BoardState {
  projectName: string;
  scope: ViewScope;
  tasks: BoardTask[];
  sources: SourceStatus[];
  links: Link[];
  refresh: RefreshStatus;
}

// --- CSV の一括取り込みの HTTP API(docs/画面構成.md「CSV の取り込みの API」) ---

export type CsvFileState = FileState;
export type CsvFailureReason = FailureReason;

export interface CsvImportCandidate {
  id: string;
  projectNames: string[];
  host: string;
  key: string;
  /** `csv` の場所を書いた取得元か。場所そのものは出さない */
  csvPath: boolean;
}

export interface CsvImportFile {
  index: number;
  name: string;
  state: CsvFileState;
  reason?: CsvFailureReason;
  skippedRows?: number;
  /** 取り込み先の案件の名前と取得元の名前。決まったときだけ */
  target?: { projectNames: string[]; sourceLabel: string };
  /** 選択待ちのとき。CSV のプロジェクトキーも添える */
  projectKey?: string;
  candidates?: CsvImportCandidate[];
  /** 古いので取り込まなかった CSV を、まだ預かっていて、「それでも取り込む」を選べるか */
  forceable?: boolean;
}

/** `GET`、`POST /api/csv-imports` と `POST /api/csv-imports/decisions` の応答 */
export interface CsvImportState {
  running: boolean;
  done: number;
  total: number;
  waiting: number;
  generation: number;
  files: CsvImportFile[];
  finishedAt: string | null;
}

/** 422 の本文。始めていない。名前と中身は入れない */
export interface CsvImportUploadErrors {
  errors: { index: number; code: UploadErrorCode }[];
}

export interface CsvImportDecision {
  index: number;
  action: "target" | "ignore" | "force";
  target?: string;
}

export interface CsvImportDecisionRequest {
  decisions: CsvImportDecision[];
}
