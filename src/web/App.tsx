// 画面の枠。左に案件の一覧(ナビゲーション)、右に領域。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { localDate } from "../core/date-range";
import { CACHE_SHAPE_CHANGED } from "../core/messages";
import type {
  CsvImportSummary,
  NavResponse,
  RefreshStatus,
  SavedSearchSummary,
} from "../core/messages";
import { moveProject } from "../core/project-order";
import { EMPTY_SOURCE_FORM, applyTreeEdit, formOf } from "../core/tree-edit";
import type { TreeEdit } from "../core/tree-edit";
import type { BoardApi } from "./board/api";
import { httpBoardApi, queryFromSearch } from "./board/api";
import { BoardPage } from "./board/BoardPage";
import { REFRESH_POLL_MS, createRefreshStatusStore, useRefreshStatus } from "./refresh-status";
import { NavTree } from "./NavTree";
import type { FocusRequest, ProjectMove, TreeAction } from "./NavTree";
import { DeleteDialog, EditDialog } from "./TreeDialogs";
import type { EditValues, FieldName, SubmitOutcome } from "./TreeDialogs";
import { issueText } from "./settings/issues";
import { RefetchDialog } from "./RefetchDialog";
import { StaleTasksDialog } from "./StaleTasksDialog";
import { NotFound } from "./NotFound";
import { readNavOpen, writeNavOpen } from "./nav-open";
import type { SettingsApi } from "./settings/api";
import { httpSettingsApi } from "./settings/api";
import { SettingsPage } from "./settings/SettingsPage";
import type { CsvImportApi } from "./csv-import/api";
import { httpCsvImportApi } from "./csv-import/api";
import { CsvImportPage } from "./csv-import/CsvImportPage";
import {
  CSV_IMPORT_POLL_MS,
  createCsvImportStore,
  useCsvAnnouncement,
  useCsvImportState,
} from "./csv-import/store";

type Loaded = { state: "loading" } | { state: "error" } | { state: "ready"; nav: NavResponse };

export interface AppProps {
  /** 開いている経路。`/` は課題の画面、`/settings` は設定の画面、それ以外は「見つかりません」 */
  path: string;
  /** URL のクエリ(`?project=...`)。課題の画面の範囲 */
  search?: string;
  boardApi?: BoardApi;
  settingsApi?: SettingsApi;
  csvImportApi?: CsvImportApi;
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today?: string;
}

interface TreeDialogState {
  action: TreeAction;
  initial: EditValues;
}

const NOT_FOUND_MESSAGE = {
  project: "案件がもうありません。木を読み直しました。",
  source: "取得元がもうありません。木を読み直しました。",
};
const CHANGED_OUTSIDE =
  "設定が外で変わりました。木を読み直しました。内容を見直して、もう一度保存してください。";

function focusTree(id: string) {
  setTimeout(() => {
    document.querySelector<HTMLElement>(`[data-tree-focus="${CSS.escape(id)}"]`)?.focus();
  }, 0);
}

const IDLE_CSV_IMPORT: CsvImportSummary = { running: false, done: 0, total: 0, waiting: 0 };

/** 「CSV の取り込み」。共通操作の領域に置き、折りたたんでも隠さない。進み具合と選択待ちを添える */
function CsvImportLink({
  summary,
  current,
  announcement,
}: {
  summary: CsvImportSummary;
  current: boolean;
  announcement: string;
}) {
  return (
    <>
      <a
        href="/csv-import"
        class="csv-import-link"
        title="CSV の取り込み"
        aria-label="CSV の取り込み"
        aria-current={current ? "page" : undefined}
        onClick={(event) => {
          // すでに開いていれば、新しく開かず、その画面を前に出す
          if (!current) return;
          event.preventDefault();
          document.getElementById("csv-import-title")?.focus();
        }}
      >
        CSV の取り込み
      </a>
      {summary.running && (
        <span class="csv-import-progress">{` ${String(summary.done)}/${String(summary.total)}`}</span>
      )}
      {summary.waiting > 0 && (
        <span class="csv-import-waiting">{` 選択待ち ${String(summary.waiting)}件`}</span>
      )}
      {announcement !== "" && (
        <p role="status" class="nav-status csv-import-announcement">
          {announcement}
        </p>
      )}
    </>
  );
}

function Navigation({
  nav,
  syncStatus,
  csvImport,
  csvCurrent,
  csvAnnouncement,
  onRefetch,
  boardApi,
  onStaleDeleted,
  open,
  onToggle,
  currentProject,
  onMove,
  onDeleteSavedSearch,
  onUndoSavedSearch,
  undoSavedSearch,
  focusRequest,
  statusMessage,
  alertMessage,
  onAction,
}: {
  nav: NavResponse;
  syncStatus: RefreshStatus | null;
  csvImport: CsvImportSummary;
  csvCurrent: boolean;
  csvAnnouncement: string;
  onRefetch: () => void;
  boardApi: BoardApi;
  onStaleDeleted: () => void;
  open: boolean;
  onToggle: () => void;
  currentProject: string | undefined;
  onMove: (move: ProjectMove) => void;
  onDeleteSavedSearch: (project: string, id: number) => void;
  onUndoSavedSearch: () => void;
  undoSavedSearch: { project: string; saved: SavedSearchSummary } | null;
  focusRequest: FocusRequest;
  statusMessage: string;
  alertMessage: string;
  onAction: (action: TreeAction, trigger: HTMLElement) => void;
}) {
  return (
    <>
      <button
        type="button"
        class="nav-toggle"
        aria-expanded={open}
        aria-controls="project-tree"
        // 閉じた列は狭く、文字は1字ずつ折り返して読めないので、記号にして名前は読み上げとツールチップで伝える
        aria-label={open ? undefined : "案件の一覧を開く"}
        title={open ? undefined : "案件の一覧を開く"}
        onClick={onToggle}
      >
        {open ? "案件の一覧を閉じる" : "»"}
      </button>
      <div class="nav-common-actions">
        <RefetchDialog
          summary={nav.refetch}
          disabled={syncStatus?.running === true || csvImport.running}
          onConfirm={onRefetch}
        />
        {boardApi.staleTasks !== undefined && boardApi.deleteStaleTasks !== undefined && (
          <StaleTasksDialog
            count={boardApi.staleTasks}
            remove={boardApi.deleteStaleTasks}
            disabled={syncStatus?.running === true || csvImport.running}
            onDeleted={onStaleDeleted}
          />
        )}
        <CsvImportLink summary={csvImport} current={csvCurrent} announcement={csvAnnouncement} />
      </div>
      {statusMessage !== "" && (
        <p role="status" class="nav-status">
          {statusMessage}
        </p>
      )}
      {alertMessage !== "" && (
        <p role="alert" class="nav-status">
          {alertMessage}
        </p>
      )}
      {undoSavedSearch !== null && (
        <p role="status" class="saved-search-undo">
          保存した検索「{undoSavedSearch.saved.name}」を消しました。
          <button type="button" onClick={onUndoSavedSearch}>
            元に戻す
          </button>
        </p>
      )}
      {open && nav.missingConnections.length > 0 && (
        <p role="status" class="missing-connections">
          {`取得元のない案件があります: ${nav.missingConnections.join("、")}。設定の画面で取得元を足してください。`}
        </p>
      )}
      {open && (
        <button
          type="button"
          class="tree-add-project"
          data-tree-focus="add-project"
          aria-label="案件を足す"
          onClick={(event) => {
            onAction({ kind: "add-project" }, event.currentTarget);
          }}
        >
          + 案件を足す
        </button>
      )}
      {open && nav.projects.length === 0 && <p>案件がまだありません。</p>}
      {open && (
        <NavTree
          nav={nav}
          currentProject={currentProject}
          onMove={onMove}
          onDeleteSavedSearch={onDeleteSavedSearch}
          onAction={onAction}
          focusRequest={focusRequest}
        />
      )}
    </>
  );
}

/** 開いている入力の画面か、消す確認 */
function TreeDialog({
  state,
  nav,
  run,
  onClose,
}: {
  state: TreeDialogState;
  nav: NavResponse;
  run: (edit: TreeEdit, done: { status: string; focusId: string }) => Promise<SubmitOutcome>;
  onClose: (restoreFocus: boolean) => void;
}) {
  const { action, initial } = state;
  if (action.kind === "add-project") {
    return (
      <EditDialog
        title="案件を足す"
        fields={["name", "key", "url", "startField", "dueField", "csv"]}
        initial={initial}
        notes={[
          "案件には、取得元が1つ必要です。足しても、管理ツールへは取りに行きません。課題は、更新を押すまで空です。",
        ]}
        submit={(values) =>
          run(
            {
              kind: "add-project",
              name: values.name,
              key: values.key,
              source: values.source,
            },
            {
              status: `案件「${values.name}」を足しました`,
              focusId: `project-link:${values.name}`,
            },
          )
        }
        onClose={onClose}
      />
    );
  }
  if (action.kind === "edit-project") {
    return (
      <EditDialog
        title={`${action.project}を編集`}
        fields={["name", "key"]}
        initial={initial}
        notes={[
          "キーを変えると、この案件の課題は、次の更新か全部取り直しまで空になります。前のキーの控えは、そのときに片付きます。",
        ]}
        submit={(values) =>
          run(
            { kind: "edit-project", project: action.project, name: values.name, key: values.key },
            {
              status: `案件「${values.name}」を保存しました`,
              focusId: `project-edit:${values.name}`,
            },
          )
        }
        onClose={onClose}
      />
    );
  }
  if (action.kind === "add-source") {
    return (
      <EditDialog
        title={`${action.project}に取得元を足す`}
        fields={["url", "startField", "dueField", "csv"]}
        initial={initial}
        notes={["足しても、管理ツールへは取りに行きません。課題は、更新を押すまで空です。"]}
        submit={(values) =>
          run(
            { kind: "add-source", project: action.project, source: values.source },
            {
              status: `案件「${action.project}」に取得元を足しました`,
              focusId: `source-add:${action.project}`,
            },
          )
        }
        onClose={onClose}
      />
    );
  }
  if (action.kind === "edit-source") {
    const position = action.source.position ?? 0;
    return (
      <EditDialog
        title={`${action.source.label}を編集`}
        fields={["url", "startField", "dueField", "csv"]}
        initial={initial}
        notes={[
          "URL を変えると、新しい URL の課題は、次の更新か全部取り直しまで空になります。前の URL の控えは、そのときに片付きます。",
        ]}
        submit={(values) =>
          run(
            { kind: "edit-source", project: action.project, position, source: values.source },
            {
              status: `案件「${action.project}」の取得元を保存しました`,
              focusId: `source-edit:${action.project}:${String(position)}`,
            },
          )
        }
        onClose={onClose}
      />
    );
  }
  const project = nav.projects.find((p) => p.name === action.project);
  const confirm = async (edit: TreeEdit, status: string, focusId: string) => {
    const outcome = await run(edit, { status, focusId });
    if (outcome.kind === "saved") return { kind: "deleted" as const };
    if (outcome.kind === "gone") return { kind: "gone" as const };
    return {
      kind: "retry" as const,
      message:
        outcome.kind === "invalid"
          ? (outcome.message ?? "保存できませんでした。何も消していません。")
          : outcome.message,
    };
  };
  if (action.kind === "delete-source") {
    const position = action.source.position ?? 0;
    return (
      <DeleteDialog
        title={`取得元「${action.source.label}」を消しますか`}
        lines={[
          `取得元「${action.source.label}」を、案件「${action.project}」から外します。`,
          "この取得元の課題は、木と課題の画面に出なくなります。",
          "手元の控えは、ほかの案件が同じ取得元を使っていなければ、次の更新か全部取り直しのときに片付きます。",
          "元のサービスの課題と、案件の保存した検索条件は変わりません。",
        ]}
        confirm={() =>
          confirm(
            { kind: "delete-source", project: action.project, position },
            `案件「${action.project}」から取得元を外しました`,
            `project-link:${action.project}`,
          )
        }
        onClose={onClose}
      />
    );
  }
  const names = (project?.services ?? []).flatMap((service) =>
    service.sources.map((source) => source.label),
  );
  const index = nav.projects.findIndex((p) => p.name === action.project);
  const neighbor = nav.projects[index + 1] ?? nav.projects[index - 1];
  return (
    <DeleteDialog
      title={`案件「${action.project}」を消しますか`}
      lines={[
        `案件「${action.project}」と、取得元 ${String(names.length)}件(${names.join("、")})を消します。`,
        "手元の控えは、ほかの案件が同じ取得元を使っていなければ、次の更新か全部取り直しのときに片付きます。",
        "元のサービスの課題は消えません。検索の履歴は残ります。",
      ]}
      savedSearches={project?.savedSearches ?? []}
      confirm={() =>
        confirm(
          { kind: "delete-project", project: action.project },
          `案件「${action.project}」を消しました`,
          neighbor === undefined ? "add-project" : `project-link:${neighbor.name}`,
        )
      }
      onClose={onClose}
    />
  );
}

export function App({
  path,
  search = "",
  boardApi = httpBoardApi,
  settingsApi,
  csvImportApi = httpCsvImportApi,
  today = localDate(new Date()),
}: AppProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [navOpen, setNavOpen] = useState(() => readNavOpen());
  const [focusRequest, setFocusRequest] = useState<FocusRequest>(null);
  const [navStatus, setNavStatus] = useState("");
  const [undoSavedSearch, setUndoSavedSearch] = useState<{
    project: string;
    saved: SavedSearchSummary;
  } | null>(null);
  // 古い課題を消したあとに、課題の画面を読み直す合図
  const [reloadToken, setReloadToken] = useState(0);
  const [navAlert, setNavAlert] = useState("");
  const [treeDialog, setTreeDialog] = useState<TreeDialogState | null>(null);
  const treeTrigger = useRef<HTMLElement | null>(null);
  // 入力の画面を開いたときの設定の revision。保存で、外で変わったかを見分ける
  const openRevision = useRef<number | undefined>(undefined);
  const settings = settingsApi ?? httpSettingsApi;

  const loadNav = useCallback(
    (onLoaded?: () => void) => {
      let active = true;
      boardApi.nav().then(
        (nav) => {
          if (active) {
            setLoaded({ state: "ready", nav });
            onLoaded?.();
          }
        },
        () => {
          if (active) setLoaded({ state: "error" });
        },
      );
      return () => {
        active = false;
      };
    },
    [boardApi],
  );

  useEffect(() => loadNav(), [loadNav]);

  const refreshStatus = useMemo(
    () => createRefreshStatusStore(() => boardApi.status(), REFRESH_POLL_MS),
    [boardApi],
  );
  useEffect(
    () => () => {
      refreshStatus.dispose();
    },
    [refreshStatus],
  );
  const syncStatus = useRefreshStatus(refreshStatus);

  const csvStore = useMemo(
    () => createCsvImportStore(csvImportApi, CSV_IMPORT_POLL_MS),
    [csvImportApi],
  );
  useEffect(
    () => () => {
      csvStore.dispose();
    },
    [csvStore],
  );
  const csvState = useCsvImportState(csvStore);
  const csvAnnouncement = useCsvAnnouncement(csvState);
  const navCsv =
    loaded.state === "ready" ? (loaded.nav.csvImport ?? IDLE_CSV_IMPORT) : IDLE_CSV_IMPORT;
  const csvSummary: CsvImportSummary =
    csvState === null
      ? navCsv
      : {
          running: csvState.running,
          done: csvState.done,
          total: csvState.total,
          waiting: csvState.waiting,
        };

  // ナビゲーションが、進んでいる取り込みや選択待ちを知らせたら、様子を読み始める(ほかのタブで始めたものも)
  const navKnowsCsv = navCsv.running || navCsv.waiting > 0;
  useEffect(() => {
    if (navKnowsCsv) void csvStore.refresh();
  }, [csvStore, navKnowsCsv]);

  // 取り込みが進んでいる間は、更新と同じ「更新中」を使うので、課題の画面も、その終わりを見張る
  const csvRunning = csvState?.running === true || navCsv.running;
  useEffect(() => {
    if (!csvRunning) return;
    const stamp = refreshStatus.stamp();
    void boardApi.status().then((next) => {
      if (next !== null) refreshStatus.accept(stamp, next);
    });
  }, [csvRunning, refreshStatus, boardApi]);

  // 取り込みが終わったら、ナビゲーションの数を読み直す
  const csvWasRunning = useRef(false);
  useEffect(() => {
    if (csvWasRunning.current && csvState?.running === false) loadNav();
    csvWasRunning.current = csvState?.running === true;
  }, [csvState?.running, loadNav]);

  // 課題の画面に戻ってきたとき、ほかのタブの更新や取り込みの様子を確かめる
  useEffect(() => {
    if (path !== "/") return undefined;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const stamp = refreshStatus.stamp();
      void boardApi.status().then((next) => {
        if (next !== null) refreshStatus.accept(stamp, next);
      });
      void csvStore.refresh();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [path, boardApi, refreshStatus, csvStore]);

  const refetch = useCallback(() => {
    const stamp = refreshStatus.stamp();
    void boardApi.refetch().then((outcome) => {
      if (outcome.kind === "started") {
        refreshStatus.accept(stamp, outcome.status);
      } else if (outcome.kind === "busy") {
        const busyStamp = refreshStatus.stamp();
        void boardApi.status().then((next) => {
          if (next !== null) refreshStatus.accept(busyStamp, next);
        });
      }
    });
  }, [boardApi, refreshStatus]);

  const restoreProjectFocus = useCallback((request: ProjectMove) => {
    setTimeout(() => {
      const buttons = [
        ...document.querySelectorAll<HTMLButtonElement>("button[data-project-move]"),
      ];
      const same = buttons.find(
        (button) =>
          button.dataset.projectMove === request.projectName &&
          button.dataset.direction === String(request.delta),
      );
      const target = same?.disabled
        ? buttons.find(
            (button) =>
              button.dataset.projectMove === request.projectName &&
              button.dataset.direction === String(-request.delta),
          )
        : same;
      target?.focus();
    }, 0);
  }, []);

  const move = useCallback(
    async ({ projectName, delta }: ProjectMove) => {
      if (loaded.state !== "ready") return;
      setFocusRequest({ projectName, delta });
      setNavStatus("案件の並びを保存しています");
      try {
        const current = await settings.load();
        const projects = moveProject(
          current.projects,
          loaded.nav.projects.map((project) => project.name),
          projectName,
          delta,
        );
        const { revision, ...document } = current;
        const outcome = await settings.save(revision, {
          ...document,
          projects,
        });
        if (outcome.kind === "saved") {
          setNavStatus("案件の並びを保存しました");
          loadNav(() => {
            restoreProjectFocus({ projectName, delta });
          });
        } else if (outcome.kind === "conflict") {
          setNavStatus("設定が外で変わったため、案件の並びを読み直しました");
          loadNav(() => {
            restoreProjectFocus({ projectName, delta });
          });
        } else if (outcome.kind === "invalid") {
          setNavStatus("設定を保存できなかったため、案件の並びを読み直しました");
          loadNav(() => {
            restoreProjectFocus({ projectName, delta });
          });
        } else {
          setNavStatus("設定を保存できなかったため、案件の並びを読み直しました");
          loadNav(() => {
            restoreProjectFocus({ projectName, delta });
          });
        }
      } catch {
        setNavStatus("設定を読み書きできなかったため、案件の並びを読み直しました");
        loadNav(() => {
          restoreProjectFocus({ projectName, delta });
        });
      }
    },
    [loaded, loadNav, restoreProjectFocus, settings],
  );

  const deleteSavedSearch = useCallback(
    (project: string, id: number) => {
      if (boardApi.deleteSearch === undefined) return;
      void boardApi.deleteSearch(project, id).then((outcome) => {
        if (outcome.kind === "deleted") {
          setUndoSavedSearch({ project, saved: outcome.saved });
          setNavStatus("保存した検索を消しました");
          loadNav();
        } else if (outcome.kind === "not-found") {
          setNavStatus("保存した検索が見つからないため、一覧を読み直しました");
          loadNav();
        } else {
          setNavStatus("保存した検索を消せなかったため、一覧を読み直しました");
          loadNav();
        }
      });
    },
    [boardApi, loadNav],
  );

  const undoSavedSearchAction = useCallback(() => {
    if (undoSavedSearch === null || boardApi.saveSearch === undefined) return;
    const { project, saved } = undoSavedSearch;
    void boardApi.saveSearch(project, saved.name, saved.keywords, saved.match).then((outcome) => {
      if (outcome.kind === "saved") {
        setUndoSavedSearch(null);
        setNavStatus("保存した検索を元に戻しました");
        loadNav();
      } else {
        setNavStatus("保存した検索を元に戻せなかったため、一覧を読み直しました");
        loadNav();
      }
    });
  }, [boardApi, loadNav, undoSavedSearch]);

  const query = queryFromSearch(search);

  const closeTree = useCallback((restoreFocus: boolean) => {
    setTreeDialog(null);
    if (restoreFocus) setTimeout(() => treeTrigger.current?.focus(), 0);
  }, []);

  const openTreeAction = useCallback(
    (action: TreeAction, trigger: HTMLElement) => {
      treeTrigger.current = trigger;
      setNavAlert("");
      void settings.load().then(
        (current) => {
          openRevision.current = current.revision;
          const project =
            action.kind === "add-project"
              ? undefined
              : current.projects.find((p) => p.name === action.project);
          let initial: EditValues = { name: "", key: "", source: EMPTY_SOURCE_FORM };
          if (action.kind !== "add-project") {
            if (project === undefined) {
              setNavAlert(NOT_FOUND_MESSAGE.project);
              loadNav();
              return;
            }
            initial = { name: project.name, key: project.key ?? "", source: EMPTY_SOURCE_FORM };
            if (action.kind === "edit-source") {
              const source = project.sources[action.source.position ?? -1];
              if (source === undefined) {
                setNavAlert(NOT_FOUND_MESSAGE.source);
                loadNav();
                return;
              }
              initial = { ...initial, source: formOf(source) };
            }
          }
          setTreeDialog({ action, initial });
        },
        () => {
          setNavAlert("設定を読めませんでした。もう一度試してください。");
        },
      );
    },
    [loadNav, settings],
  );

  /** 木の編集を、最新の設定に当てて保存する。成功したら、入力の画面を閉じ、木を作り直し、`focusId` へフォーカスを移す */
  const runTreeEdit = useCallback(
    async (edit: TreeEdit, done: { status: string; focusId: string }): Promise<SubmitOutcome> => {
      const deleting = edit.kind === "delete-project" || edit.kind === "delete-source";
      const changedOutside = (): SubmitOutcome => {
        loadNav();
        if (deleting) {
          setNavAlert(CHANGED_OUTSIDE);
          setTreeDialog(null);
          focusTree(done.focusId);
          return { kind: "gone", message: CHANGED_OUTSIDE };
        }
        return { kind: "retry", message: CHANGED_OUTSIDE };
      };
      let current;
      try {
        current = await settings.load();
      } catch {
        return { kind: "retry", message: "設定を読めませんでした。もう一度試してください。" };
      }
      const result = applyTreeEdit(current.projects, edit);
      if (result.kind === "gone") {
        setNavAlert(NOT_FOUND_MESSAGE[result.what]);
        setTreeDialog(null);
        loadNav();
        return { kind: "gone", message: NOT_FOUND_MESSAGE[result.what] };
      }
      if (result.kind === "last-source") {
        return {
          kind: "retry",
          message:
            "案件の最後の1つの取得元は消せません。案件ごと消すときは、案件の「×」を使います。",
        };
      }
      if (openRevision.current !== undefined && current.revision !== openRevision.current) {
        openRevision.current = current.revision;
        return changedOutside();
      }
      const { revision, ...document } = current;
      let outcome;
      try {
        outcome = await settings.save(revision, { ...document, projects: result.projects });
      } catch {
        outcome = { kind: "failed" as const };
      }
      if (outcome.kind === "saved") {
        openRevision.current = outcome.settings.revision;
        setNavAlert("");
        setNavStatus(done.status);
        setTreeDialog(null);
        loadNav(() => {
          focusTree(done.focusId);
        });
        if (edit.kind !== "add-project" && query?.project === edit.project) {
          setReloadToken((n) => n + 1);
        }
        return { kind: "saved" };
      }
      if (outcome.kind === "conflict") {
        openRevision.current = outcome.revision;
        return changedOutside();
      }
      if (outcome.kind === "invalid") {
        const fields: Partial<Record<FieldName, string>> = {};
        let message: string | undefined;
        const byPath = Object.entries(result.paths);
        for (const error of outcome.errors) {
          const field = byPath.find(([, path]) => path === error.path)?.[0] as
            FieldName | undefined;
          if (field === undefined) message ??= issueText(error.code);
          else fields[field] ??= issueText(error.code);
        }
        return { kind: "invalid", fields, ...(message === undefined ? {} : { message }) };
      }
      return {
        kind: "retry",
        message: "保存できませんでした。内容は残してあります。もう一度試してください。",
      };
    },
    [loadNav, query?.project, settings],
  );

  return (
    <div class={`layout ${navOpen ? "nav-open" : "nav-closed"}`}>
      <nav aria-label="案件の一覧">
        {navOpen && (
          <>
            <h1>Task Aggregator</h1>
            <ul class="nav-links">
              <li>
                <a href="/" aria-current={path === "/" ? "page" : undefined}>
                  課題
                </a>
              </li>
              <li>
                <a href="/settings" aria-current={path === "/settings" ? "page" : undefined}>
                  設定
                </a>
              </li>
            </ul>
          </>
        )}
        {loaded.state === "loading" && <p>読み込んでいます。</p>}
        {loaded.state === "error" && <p role="alert">案件の一覧を読めませんでした。</p>}
        {loaded.state === "ready" && (
          <Navigation
            nav={loaded.nav}
            syncStatus={syncStatus}
            csvImport={csvSummary}
            csvCurrent={path === "/csv-import"}
            csvAnnouncement={path === "/csv-import" ? "" : csvAnnouncement}
            onRefetch={refetch}
            boardApi={boardApi}
            onStaleDeleted={() => {
              setReloadToken((n) => n + 1);
              loadNav();
            }}
            open={navOpen}
            onToggle={() => {
              const next = !navOpen;
              setNavOpen(next);
              writeNavOpen(next);
            }}
            currentProject={query?.project}
            onMove={(request) => void move(request)}
            onDeleteSavedSearch={deleteSavedSearch}
            onUndoSavedSearch={undoSavedSearchAction}
            undoSavedSearch={undoSavedSearch}
            focusRequest={focusRequest}
            statusMessage={navStatus}
            alertMessage={navAlert}
            onAction={openTreeAction}
          />
        )}
        {loaded.state === "ready" && treeDialog !== null && (
          <TreeDialog state={treeDialog} nav={loaded.nav} run={runTreeEdit} onClose={closeTree} />
        )}
      </nav>
      <main>
        {/* 控えを作り直した起動では、課題の画面の上の帯の上に知らせる(docs/画面構成.md) */}
        {path === "/" && loaded.state === "ready" && loaded.nav.cacheRebuilt && (
          <p class="cache-rebuilt" role="status">
            {CACHE_SHAPE_CHANGED}
          </p>
        )}
        {path === "/csv-import" ? (
          <CsvImportPage
            api={csvImportApi}
            store={csvStore}
            onSettled={() => {
              loadNav();
            }}
          />
        ) : path === "/settings" ? (
          <SettingsPage
            api={settings}
            csvWaiting={csvSummary.waiting}
            onSaved={() => {
              // 設定を保存したら、ナビゲーションを作り直す(docs/画面構成.md「ナビゲーション」)
              loadNav();
            }}
          />
        ) : path === "/" ? (
          query === null ? (
            <section aria-labelledby="board-title">
              <h2 id="board-title">課題</h2>
              <p>案件を選ぶと、課題がここに出ます。</p>
            </section>
          ) : (
            <BoardPage
              query={query}
              savedSearch={
                query.savedSearch === undefined || loaded.state !== "ready"
                  ? undefined
                  : (loaded.nav.projects
                      .find((project) => project.name === query.project)
                      ?.savedSearches?.find((saved) => String(saved.id) === query.savedSearch) ??
                    null)
              }
              today={today}
              api={boardApi}
              onReloaded={loadNav}
              refreshStatus={refreshStatus}
              reloadToken={reloadToken}
            />
          )
        ) : (
          <NotFound />
        )}
      </main>
    </div>
  );
}
