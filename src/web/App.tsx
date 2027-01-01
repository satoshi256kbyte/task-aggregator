// 画面の枠。左に案件の一覧(ナビゲーション)、右に領域。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { localDate } from "../core/date-range";
import { CACHE_SHAPE_CHANGED } from "../core/messages";
import type { NavResponse, RefreshStatus, SavedSearchSummary } from "../core/messages";
import { moveProject } from "../core/project-order";
import type { BoardApi } from "./board/api";
import { httpBoardApi, queryFromSearch } from "./board/api";
import { BoardPage } from "./board/BoardPage";
import { REFRESH_POLL_MS, createRefreshStatusStore, useRefreshStatus } from "./refresh-status";
import { NavTree } from "./NavTree";
import type { FocusRequest, ProjectMove } from "./NavTree";
import { RefetchDialog } from "./RefetchDialog";
import { StaleTasksDialog } from "./StaleTasksDialog";
import { NotFound } from "./NotFound";
import { readNavOpen, writeNavOpen } from "./nav-open";
import type { SettingsApi } from "./settings/api";
import { httpSettingsApi } from "./settings/api";
import { SettingsPage } from "./settings/SettingsPage";

type Loaded = { state: "loading" } | { state: "error" } | { state: "ready"; nav: NavResponse };

export interface AppProps {
  /** 開いている経路。`/` は課題の画面、`/settings` は設定の画面、それ以外は「見つかりません」 */
  path: string;
  /** URL のクエリ(`?project=...`)。課題の画面の範囲 */
  search?: string;
  boardApi?: BoardApi;
  settingsApi?: SettingsApi;
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today?: string;
}

function Navigation({
  nav,
  syncStatus,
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
}: {
  nav: NavResponse;
  syncStatus: RefreshStatus | null;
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
          disabled={syncStatus?.running === true}
          onConfirm={onRefetch}
        />
        {boardApi.staleTasks !== undefined && boardApi.deleteStaleTasks !== undefined && (
          <StaleTasksDialog
            count={boardApi.staleTasks}
            remove={boardApi.deleteStaleTasks}
            disabled={syncStatus?.running === true}
            onDeleted={onStaleDeleted}
          />
        )}
      </div>
      {statusMessage !== "" && (
        <p role="status" class="nav-status">
          {statusMessage}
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
      {open &&
        (nav.projects.length === 0 ? (
          <p>案件がまだありません。</p>
        ) : (
          <NavTree
            nav={nav}
            currentProject={currentProject}
            onMove={onMove}
            onDeleteSavedSearch={onDeleteSavedSearch}
            focusRequest={focusRequest}
          />
        ))}
    </>
  );
}

export function App({
  path,
  search = "",
  boardApi = httpBoardApi,
  settingsApi,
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
          />
        )}
      </nav>
      <main>
        {/* 控えを作り直した起動では、課題の画面の上の帯の上に知らせる(docs/画面構成.md) */}
        {path === "/" && loaded.state === "ready" && loaded.nav.cacheRebuilt && (
          <p class="cache-rebuilt" role="status">
            {CACHE_SHAPE_CHANGED}
          </p>
        )}
        {path === "/settings" ? (
          <SettingsPage
            api={settings}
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
