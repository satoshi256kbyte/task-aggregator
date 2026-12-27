// 画面の枠。左に案件の一覧(ナビゲーション)、右に領域。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useCallback, useEffect, useState } from "preact/hooks";
import { localDate } from "../core/date-range";
import { CACHE_SHAPE_CHANGED } from "../core/messages";
import type { NavResponse, RefreshStatus } from "../core/messages";
import type { BoardApi } from "./board/api";
import { httpBoardApi, queryFromSearch, queryString } from "./board/api";
import { BoardPage } from "./board/BoardPage";
import { RefetchDialog } from "./RefetchDialog";
import { SERVICE_NAMES } from "./board/labels";
import { NotFound } from "./NotFound";
import type { SettingsApi } from "./settings/api";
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
}: {
  nav: NavResponse;
  syncStatus: RefreshStatus | null;
  onRefetch: () => void;
}) {
  return (
    <>
      <div class="nav-common-actions">
        <RefetchDialog
          summary={nav.refetch}
          disabled={syncStatus?.running === true}
          onConfirm={onRefetch}
        />
      </div>
      {nav.missingConnections.length > 0 && (
        <p role="status" class="missing-connections">
          {`取得元のない案件があります: ${nav.missingConnections.join("、")}。設定の画面で取得元を足してください。`}
        </p>
      )}
      {nav.projects.length === 0 ? (
        <p>案件がまだありません。</p>
      ) : (
        <ul class="project-list">
          {nav.projects.map((project) => (
            <li key={project.name}>
              <a href={`/?${queryString({ project: project.name })}`}>{project.name}</a>
              <ul>
                {project.services.map((service) => (
                  <li key={service.service}>
                    <a
                      href={`/?${queryString({ project: project.name, service: service.service })}`}
                    >
                      {SERVICE_NAMES[service.service]}
                    </a>
                    <ul>
                      {service.sources.map((source) => (
                        <li key={source.key}>
                          <a
                            href={`/?${queryString({ project: project.name, source: source.key })}`}
                            title={source.url}
                          >
                            {source.label}
                          </a>
                          {source.failed && (
                            <span class="failed" role="img" aria-label="前回の取得が失敗しました">
                              ⚠
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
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

  const loadNav = useCallback(() => {
    let active = true;
    boardApi.nav().then(
      (nav) => {
        if (active) setLoaded({ state: "ready", nav });
      },
      () => {
        if (active) setLoaded({ state: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [boardApi]);

  useEffect(() => loadNav(), [loadNav]);

  const [syncStatus, setSyncStatus] = useState<RefreshStatus | null>(null);
  useEffect(() => {
    if (syncStatus?.running !== true) return undefined;
    const timer = setInterval(() => {
      void boardApi.status().then((next) => {
        if (next !== null) setSyncStatus(next);
      });
    }, 2000);
    return () => {
      clearInterval(timer);
    };
  }, [boardApi, syncStatus?.running]);

  const refetch = useCallback(() => {
    void boardApi.refetch().then((outcome) => {
      if (outcome.kind === "started") {
        setSyncStatus(outcome.status);
      } else if (outcome.kind === "busy") {
        void boardApi.status().then((next) => {
          if (next !== null) setSyncStatus(next);
        });
      }
    });
  }, [boardApi]);

  const query = queryFromSearch(search);

  return (
    <div class="layout">
      <nav aria-label="案件の一覧">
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
        <h2>案件</h2>
        {loaded.state === "loading" && <p>読み込んでいます。</p>}
        {loaded.state === "error" && <p role="alert">案件の一覧を読めませんでした。</p>}
        {loaded.state === "ready" && (
          <Navigation nav={loaded.nav} syncStatus={syncStatus} onRefetch={refetch} />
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
            {...(settingsApi === undefined ? {} : { api: settingsApi })}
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
              today={today}
              api={boardApi}
              onReloaded={loadNav}
              syncStatus={syncStatus}
              onSyncStatus={setSyncStatus}
            />
          )
        ) : (
          <NotFound />
        )}
      </main>
    </div>
  );
}
