// 課題の画面(docs/画面構成.md「課題の画面」)。開いただけでは外へ通信せず、サーバーの控えを見せる。
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { defaultRange, inRange } from "../../core/date-range";
import type { DateRange as Range } from "../../core/date-range";
import type {
  BoardState,
  BoardTask,
  RefreshStatus as Status,
  SavedSearchSummary,
} from "../../core/messages";
import type { Service } from "../../core/types";
import { pullRequestsOnly } from "../../core/pull-requests";
import { initialFilter, lastRefreshed, visibleSources } from "../../core/view-state";
import type { ViewFilter } from "../../core/view-state";
import type { BoardApi, BoardQuery, SavedSearchSaveOutcome } from "./api";
import { httpBoardApi, pageQueryString, queryString } from "./api";
import { REFRESH_POLL_MS, createRefreshStatusStore, useRefreshStatus } from "../refresh-status";
import type { RefreshStatusStore } from "../refresh-status";
import { DateRange } from "./DateRange";
import { BurndownView } from "./BurndownView";
import { GanttView } from "./GanttView";
import { SearchBox } from "./SearchBox";
import { matchesKeywords } from "../../core/search";
import type { Keyword, MatchMode } from "../../core/search";
import { Problems } from "./Problems";
import { RefreshStatus } from "./RefreshStatus";
import { SERVICE_NAMES } from "./labels";
import { rowKey, TaskList } from "./TaskList";
import type { BoardView } from "./ViewSwitch";
import { INITIAL_VIEW, ViewSwitch } from "./ViewSwitch";
import { linkList, markdownLink } from "../../core/task-links";
import { listEntries } from "../../core/list-tree";
import { nextListSort, sortListTasks } from "../../core/list-sort";
import type { ListSort, ListSortColumn } from "../../core/list-sort";
import { countTags, matchesTags } from "../../core/tags";
import type { Tag } from "../../core/tags";
import { TagControls } from "./PullTags";
import type { AssigneeChoice } from "../../core/assignee";
import { choiceKey, collectSpellings } from "../../core/name-matching";
import { sessionStore, writeHandoff } from "../name-matching-store";
import type { HandoffStore } from "../name-matching-store";
import type { MatchingKind } from "./AssigneeNames";
import { NameMatchingBar } from "./NameMatchingBar";

const SERVICE_ORDER: readonly Service[] = ["backlog", "github", "gitlab"];

type Loaded =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "failed" }
  | { kind: "ready"; state: BoardState };

export interface BoardPageProps {
  query: BoardQuery;
  /** URL の savedSearch に対応する保存条件。null は存在しない識別子 */
  savedSearch?: SavedSearchSummary | null | undefined;
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today: string;
  api?: BoardApi;
  /** 更新中のあいだ、更新の様子を問い合わせる間隔(ミリ秒) */
  pollMs?: number;
  /** 更新のあとで state を読み直した。ナビゲーションの失敗の印を新しくするため */
  onReloaded?: () => void;
  /** App と共有する更新状態の持ち主。渡さなければ、この画面だけで持つ */
  refreshStatus?: RefreshStatusStore;
  /** 変わると、範囲とキーワードを残したまま、課題を読み直す(古い課題を消したあと) */
  reloadToken?: number;
  /** リンクを書き込む先。渡さなければブラウザーのクリップボード。null は使えないこと */
  clipboard?: Clipboard | null;
  /** 名寄せの一時データを置く先。渡さなければ同じタブの sessionStorage。null は使えないこと */
  nameMatchingStore?: HandoffStore | null;
  /** 設定の画面へ移る。渡さなければブラウザーの移動 */
  navigate?: (path: string) => void;
  /** 検索の履歴を置く先。渡さなければブラウザーの localStorage。null は使えないこと */
  historyStorage?: Storage | null;
}

/** 書き込みだけを使う。テストでは作り物を渡す */
export interface Clipboard {
  writeText: (text: string) => Promise<void>;
}

function browserClipboard(): Clipboard | null {
  // 安全な場所(127.0.0.1 や https)でないと、navigator.clipboard はない
  // 型では常にあるが、安全でない場所では項目そのものがない
  return typeof navigator !== "undefined" && "clipboard" in navigator ? navigator.clipboard : null;
}

function inFilter(task: BoardTask, filter: ViewFilter): boolean {
  return (
    filter.services.includes(task.service) &&
    (filter.sourceKey === null || filter.sourceKey === task.sourceKey)
  );
}

function ServiceToggles({
  state,
  filter,
  onChange,
}: {
  state: BoardState;
  filter: ViewFilter;
  onChange: (filter: ViewFilter) => void;
}) {
  if (state.scope.kind === "source") {
    // 取得元の行から開いたときは、サービスの印を出さず、案件の全部へ戻す道を出す
    return (
      <a class="back-to-project" href={`/?${queryString({ project: state.projectName })}`}>
        案件の全部を見る
      </a>
    );
  }
  const services = SERVICE_ORDER.filter((s) => state.sources.some((x) => x.service === s));
  return (
    <div class="service-toggles" role="group" aria-label="見せるサービス">
      {services.map((service) => {
        const on = filter.services.includes(service);
        return (
          <button
            key={service}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = on
                ? filter.services.filter((s) => s !== service)
                : SERVICE_ORDER.filter((s) => s === service || filter.services.includes(s));
              onChange({ ...filter, services: next });
            }}
          >
            {SERVICE_NAMES[service]}
          </button>
        );
      })}
    </div>
  );
}

interface BoardProps {
  state: BoardState;
  query: BoardQuery;
  today: string;
  status: Status;
  pending: boolean;
  postponed: boolean;
  onRefresh: () => void;
  onRedraw: () => void;
  onPostpone: () => void;
  clipboard: Clipboard | null;
  nameMatchingStore: HandoffStore | null;
  navigate: (path: string) => void;
  initialKeywords: Keyword[];
  initialMatch: MatchMode;
  historyStorage?: Storage | null;
  onSaveSearch?:
    | ((
        name: string,
        keywords: readonly Keyword[],
        match: MatchMode,
      ) => Promise<SavedSearchSaveOutcome>)
    | undefined;
}

function Board({
  state,
  query,
  today,
  status,
  pending,
  postponed,
  onRefresh,
  onRedraw,
  onPostpone,
  clipboard,
  nameMatchingStore,
  navigate,
  initialKeywords,
  initialMatch,
  historyStorage,
  onSaveSearch,
}: BoardProps) {
  const initial = useMemo(() => defaultRange(today), [today]);
  const [range, setRange] = useState<Range>(initial);
  const [filter, setFilter] = useState<ViewFilter>(() => initialFilter(state.scope, state.sources));
  const [pullOnly, setPullOnly] = useState(query.pulls === "only");
  const [view, setView] = useState<BoardView>(() =>
    query.pulls === "only" ? "list" : INITIAL_VIEW,
  );
  // イナズマ線は、ページを開くたびに出す(状態は保存しない)
  const [showLine, setShowLine] = useState(true);
  // 子課題を隠すかも、ページを開くたびに隠さない状態から始める。表示だけで、集計と通信には関わらない
  const [hideChildren, setHideChildren] = useState(false);

  const sources = visibleSources(state.sources, filter);
  // 保存条件を開いたときだけ初期値にし、以後の札変更は画面内だけにする
  const [keywords, setKeywords] = useState<Keyword[]>(() => [...initialKeywords]);
  // 組み合わせ方も、保存条件を開いたときだけ初期値にする。札がなくなったら標準に戻す
  const [match, setMatch] = useState<MatchMode>(initialMatch);
  // PR/MRの絞り込みは画面内だけで行い、/api/stateのクエリには含めない。
  const inScope = state.tasks.filter((task) => inFilter(task, filter));
  const pullScope = pullOnly ? pullRequestsOnly(inScope) : inScope;
  // 組の題に、組に入れた元の名前を結ぶ。ポインターを合わせると見られる
  const milestoneTips = new Map<string, string>();
  for (const task of pullScope) {
    for (const choice of task.milestoneChoices ?? []) {
      if (choice.spellings.length >= 2) {
        milestoneTips.set(choice.displayName, choice.spellings.join("、"));
      }
    }
  }
  const shown = pullScope.filter((task) => matchesKeywords(task, keywords, match));
  const tasks = shown.filter((task) => inRange(task, range));
  const [selectedTags, setSelectedTags] = useState<ReadonlySet<Tag>>(new Set());
  const [listSort, setListSort] = useState<ListSort | null>(null);
  const tagged = tasks.filter((task) => matchesTags(task, selectedTags));
  const sortedListTasks = sortListTasks(tagged, listSort);
  // PR/MRだけの画面と札で絞った画面は、親課題を隠して平らにする(docs/画面構成.md)。
  const listEntriesForView = listEntries(
    sortedListTasks,
    state.links,
    pullOnly || selectedTags.size > 0,
    hideChildren,
  );
  const fetchedAt = lastRefreshed(sources);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [copyNote, setCopyNote] = useState("");
  const visibleKeys = [...new Set(listEntriesForView.map((entry) => rowKey(entry.task)))];
  const visibleKey = visibleKeys.join("\u0000");
  // 見えなくなった課題は、選択から外す。見えない課題のリンクを、知らないうちに渡さないため
  useEffect(() => {
    const visible = new Set(visibleKey === "" ? [] : visibleKey.split("\u0000"));
    setSelected((current) => {
      const kept = [...current].filter((key) => visible.has(key));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [visibleKey]);

  const write = (text: string, done: string) => {
    if (clipboard === null) {
      setCopyNote("コピーできませんでした。このブラウザーでは、クリップボードに書き込めません");
      return;
    }
    clipboard.writeText(text).then(
      () => {
        setCopyNote(done);
      },
      () => {
        setCopyNote(
          "コピーできませんでした。ブラウザーがクリップボードへの書き込みを許していません",
        );
      },
    );
  };
  const copyOne = (task: BoardTask) => {
    if (task.openUrl === undefined) return;
    write(markdownLink(task.title, task.openUrl), "リンクをコピーしました");
  };
  const chosen = (() => {
    const byId = new Map<string, BoardTask>();
    for (const entry of listEntriesForView) byId.set(rowKey(entry.task), entry.task);
    return [...byId.values()].filter((task) => selected.has(rowKey(task)));
  })();
  const copySelected = () => {
    const result = linkList(chosen);
    if (result.copied === 0) {
      setCopyNote(
        `リンクのある課題がないため、コピーしませんでした(リンクのない課題: ${String(result.skipped)}件)`,
      );
      return;
    }
    const skipped =
      result.skipped > 0 ? `。リンクのない ${String(result.skipped)}件は入れていません` : "";
    write(result.text, `${String(result.copied)}件のリンクをコピーしました${skipped}`);
  };
  const openSelected = () => {
    const openable = chosen.filter(
      (task): task is BoardTask & { openUrl: string } => task.openUrl !== undefined,
    );
    const skipped = chosen.length - openable.length;
    const targets = openable.slice(0, 10);
    const overLimit = openable.length - targets.length;
    let opened = 0;
    let blocked = 0;
    for (const task of targets) {
      try {
        const popup = typeof window !== "undefined" ? window.open(task.openUrl, "_blank") : null;
        if (popup !== null) {
          // noopenerを即座に設定し、元ページを参照できない新しいタブにする
          popup.opener = null;
          opened += 1;
        } else {
          blocked += 1;
        }
      } catch {
        blocked += 1;
      }
    }
    const note =
      opened > 0
        ? `${String(opened)}件の課題をブラウザーで開きました`
        : "開ける課題がないため、ブラウザーで開きませんでした";
    const skippedNote = skipped > 0 ? `。リンクのない ${String(skipped)}件は開いていません` : "";
    const limitNote = overLimit > 0 ? `。上限を超えた ${String(overLimit)}件は開いていません` : "";
    const blockedNote =
      blocked > 0 ? `。ブラウザーに拒否された ${String(blocked)}件があります` : "";
    const popupNote =
      blocked > 0
        ? "。このサイトのポップアップを許可すると、次から選んだ課題をまとめて開けます"
        : "";
    setCopyNote(`${note}${skippedNote}${limitNote}${blockedNote}${popupNote}`);
  };
  const toggle = (key: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  // 名寄せ中の選択。見えなくなった名前も、選んだままにする(更新や絞り込みで消さない)
  const [matching, setMatching] = useState<ReadonlyMap<string, AssigneeChoice> | null>(null);
  const [matchingNote, setMatchingNote] = useState("");
  const [matchingKind, setMatchingKind] = useState<MatchingKind>("assignee");
  const matchingControl =
    matching === null
      ? undefined
      : {
          kind: matchingKind,
          selected: new Set(matching.keys()),
          onToggle: (choice: AssigneeChoice) => {
            setMatching((current) => {
              const next = new Map(current ?? []);
              const key = choiceKey(choice);
              if (next.has(key)) next.delete(key);
              else next.set(key, choice);
              return next;
            });
          },
        };
  const chosenChoices = matching === null ? [] : [...matching.values()];
  // マイルストーンの組は、名前が2つ以上ないと保存できない(docs/データ構造.md「milestoneGroups」)
  const minSpellings = matchingKind === "milestone" ? 2 : 1;
  const saveMatching = () => {
    const spellings = collectSpellings(chosenChoices);
    if (spellings.length < minSpellings) return;
    if (!writeHandoff(nameMatchingStore, { version: 1, kind: matchingKind, spellings })) {
      setMatchingNote(
        `選んだ${matchingKind === "milestone" ? "マイルストーン名" : "担当者名"}を設定の画面へ渡せませんでした。このブラウザーでは、タブの一時保存を使えません`,
      );
      return;
    }
    navigate("/settings");
  };
  const neverFetched = sources.length > 0 && sources.every((s) => s.fetchedAt === null);

  return (
    <section aria-labelledby="board-title" class="board">
      <header class="board-bar">
        <h2 id="board-title">{state.projectName}</h2>
        <button type="button" class="refresh" disabled={status.running} onClick={onRefresh}>
          更新
        </button>
        <RefreshStatus
          status={status}
          pending={pending}
          postponed={postponed}
          sources={state.sources}
          onRedraw={onRedraw}
          onPostpone={onPostpone}
        />
        <SearchBox
          tasks={pullScope}
          milestoneTips={milestoneTips}
          keywords={keywords}
          onChange={(next) => {
            setKeywords(next);
            if (next.length === 0) setMatch("by-kind");
          }}
          match={match}
          onMatchChange={setMatch}
          resultCount={shown.length}
          {...(historyStorage === undefined ? {} : { historyStorage })}
          onSave={onSaveSearch}
        />
        <ViewSwitch
          view={view}
          onChange={(next) => {
            setView(next);
            if (pullOnly && next !== "list") {
              setPullOnly(false);
              if (typeof window !== "undefined") {
                const url = new URL(window.location.href);
                url.searchParams.delete("pulls");
                window.history.replaceState(null, "", url);
              }
            }
          }}
        />
        <NameMatchingBar
          active={matching !== null}
          kind={matchingKind}
          onKind={(next) => {
            // 種類が変わると、選んだ名前の意味が変わるので、選択を捨てる
            setMatchingKind(next);
            setMatching(new Map());
            setMatchingNote("");
          }}
          minSpellings={minSpellings}
          canStart={view !== "burndown"}
          choiceCount={chosenChoices.length}
          spellingCount={collectSpellings(chosenChoices).length}
          note={matchingNote}
          onStart={() => {
            setMatchingKind("assignee");
            setMatching(new Map());
            setMatchingNote("");
          }}
          onSave={saveMatching}
          onCancel={() => {
            setMatching(null);
            setMatchingNote("");
          }}
        />
        {pullOnly && (
          <p class="pull-only-note" role="status">
            PR/MR だけを見せています。
            <a class="back-to-project" href={`/?${queryString({ project: state.projectName })}`}>
              案件の全部を見る
            </a>
          </p>
        )}
        {/* バーンダウンは親子の木を持たないので、スイッチを出さない */}
        {view !== "burndown" && (
          <label class="lightning-switch">
            <input
              type="checkbox"
              role="switch"
              aria-label="子課題を隠す"
              checked={hideChildren}
              onChange={(event) => {
                setHideChildren(event.currentTarget.checked);
              }}
            />
            子課題を隠す
          </label>
        )}
        <ServiceToggles state={state} filter={filter} onChange={setFilter} />
        <DateRange range={range} initial={initial} onChange={setRange} />
        {/* ガントとバーンダウンを見ているときは、この2つの操作を出さない(docs/画面構成.md) */}
        {view === "list" && (
          <TagControls
            counts={countTags(tasks)}
            selected={selectedTags}
            onToggle={(tag) => {
              setSelectedTags((current) => {
                const next = new Set(current);
                if (next.has(tag)) next.delete(tag);
                else next.add(tag);
                return next;
              });
            }}
          />
        )}
        <p class="last-refreshed">
          {fetchedAt === null ? "未取得の取得元があります" : `最終更新: ${fetchedAt}`}
        </p>
      </header>
      <Problems sources={sources} />
      {neverFetched && inScope.length === 0 ? (
        <p class="empty">課題がまだありません。更新を押してください。</p>
      ) : keywords.length > 0 && shown.length === 0 ? (
        <p class="empty">
          キーワードに当てはまる課題はありません。キーワードの札を外してください。
        </p>
      ) : view === "burndown" ? (
        // バーンダウンは日付の範囲で絞らない。期間は課題の日付から決める(docs/画面構成.md)
        <BurndownView tasks={shown} today={today} />
      ) : tasks.length === 0 ? (
        <p class="empty">この範囲にかかる課題はありません。日付の範囲を動かしてください。</p>
      ) : view === "gantt" ? (
        <GanttView
          tasks={tasks}
          progressTasks={shown}
          links={state.links}
          range={range}
          today={today}
          showLine={showLine}
          onShowLineChange={setShowLine}
          {...(matchingControl === undefined ? {} : { nameMatching: matchingControl })}
          hideChildren={hideChildren}
        />
      ) : (
        <>
          <div class="list-actions">
            <button type="button" disabled={chosen.length === 0} onClick={copySelected}>
              {`選んだ課題のリンクをコピー(${String(chosen.length)}件)`}
            </button>
            <button type="button" disabled={chosen.length === 0} onClick={openSelected}>
              {`選んだ課題をブラウザで開く(${String(chosen.length)}件)`}
            </button>
            <p class="copy-note" role="status">
              {copyNote}
            </p>
          </div>
          <TaskList
            entries={listEntriesForView}
            selected={selected}
            sort={listSort}
            onSort={(column: ListSortColumn) => {
              setListSort((current) => nextListSort(current, column));
            }}
            onToggle={toggle}
            onToggleAll={(select) => {
              setSelected(select ? new Set(visibleKeys) : new Set());
            }}
            onCopy={copyOne}
            {...(matchingControl === undefined ? {} : { nameMatching: matchingControl })}
          />
        </>
      )}
    </section>
  );
}

export function BoardPage({
  query,
  savedSearch,
  today,
  api = httpBoardApi,
  pollMs = REFRESH_POLL_MS,
  onReloaded,
  clipboard = browserClipboard(),
  nameMatchingStore = sessionStore(),
  navigate = (path) => {
    window.location.assign(path);
  },
  refreshStatus,
  historyStorage,
  reloadToken = 0,
}: BoardPageProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const ownStore = useMemo(
    () => refreshStatus ?? createRefreshStatusStore(() => api.status(), pollMs),
    [refreshStatus, api, pollMs],
  );
  useEffect(
    () => () => {
      if (refreshStatus === undefined) ownStore.dispose();
    },
    [refreshStatus, ownStore],
  );
  const status = useRefreshStatus(ownStore);
  const [pending, setPending] = useState(false);
  const [postponed, setPostponed] = useState(false);
  // いま描いている state の generation。終わったときに増えていれば、描き直すかを確かめる
  const shown = useRef(0);
  // 更新中を見たあとで、終わったと分かったときだけ、描き直すかを確かめる
  const sawRunning = useRef(false);
  const loadedKind = useRef<Loaded["kind"]>("loading");
  // 範囲は key(クエリの文字)で比べる。query のオブジェクトは描くたびに作り直されるため
  const key = queryString(query);
  const pageKey = `${pageQueryString(query)}:${String(savedSearch?.id ?? "pending")}`;

  const load = useCallback(
    (onReady?: (state: BoardState) => void) => {
      const stamp = ownStore.stamp();
      void api.state(query).then((outcome) => {
        if (outcome.kind !== "ok") {
          setLoaded(outcome);
          return;
        }
        setLoaded({ kind: "ready", state: outcome.state });
        onReady?.(outcome.state);
        ownStore.accept(stamp, outcome.state.refresh);
      });
    },
    // query の中身が同じなら作り直さない。key はクエリの文字
    [key, api, ownStore],
  );

  useEffect(() => {
    setLoaded({ kind: "loading" });
    load((state) => {
      shown.current = state.refresh.generation;
      setPending(false);
      setPostponed(false);
    });
  }, [load]);

  const redraw = useCallback(() => {
    load((state) => {
      shown.current = state.refresh.generation;
      setPending(false);
      setPostponed(false);
      onReloaded?.();
    });
  }, [load, onReloaded]);

  const firstToken = useRef(reloadToken);
  useEffect(() => {
    if (reloadToken !== firstToken.current) redraw();
  }, [reloadToken]);

  loadedKind.current = loaded.kind;
  const redrawRef = useRef(redraw);
  redrawRef.current = redraw;
  useEffect(() => {
    sawRunning.current = ownStore.get()?.running === true;
    return ownStore.subscribe((next) => {
      if (next.running) {
        sawRunning.current = true;
        return;
      }
      if (!sawRunning.current) {
        // ほかのタブの更新や取り込みが、見ていないあいだに終わっていたとき
        if (next.generation > shown.current && loadedKind.current === "ready") {
          setPending(true);
          setPostponed(false);
        }
        return;
      }
      sawRunning.current = false;
      if (next.generation > shown.current) {
        setPending(true);
        setPostponed(false);
      } else if (loadedKind.current === "ready") {
        // 課題が変わらなければ確かめず、最終更新とエラーだけを新しくする
        redrawRef.current();
      }
    });
  }, [ownStore]);

  const begin = (start: () => ReturnType<BoardApi["refresh"]>) => {
    const stamp = ownStore.stamp();
    void start().then((outcome) => {
      if (outcome.kind === "started") {
        ownStore.accept(stamp, outcome.status);
      }
      // ほかのタブの更新中なら、その様子を問い合わせる
      else if (outcome.kind === "busy" && status !== null) {
        ownStore.accept(stamp, { ...status, running: true });
      }
    });
  };

  switch (loaded.kind) {
    case "loading":
      return <p>読み込んでいます。</p>;
    case "not-found":
      return <p role="alert">案件か取得元が見つかりません。案件の一覧から選び直してください。</p>;
    case "failed":
      return <p role="alert">課題を読めませんでした。ページを開き直してください。</p>;
    case "ready": {
      const saveSearch = api.saveSearch;
      if (query.savedSearch !== undefined && savedSearch === undefined) {
        return <p>読み込んでいます。</p>;
      }
      if (query.savedSearch !== undefined && savedSearch === null) {
        return <p role="alert">保存した検索条件がありません。案件の一覧から選び直してください。</p>;
      }
      return (
        <Board
          key={pageKey}
          state={loaded.state}
          query={query}
          today={today}
          status={status ?? loaded.state.refresh}
          pending={pending}
          postponed={postponed}
          onRefresh={() => {
            begin(() => api.refresh(query));
          }}
          onRedraw={redraw}
          onPostpone={() => {
            setPostponed(true);
          }}
          clipboard={clipboard}
          nameMatchingStore={nameMatchingStore}
          navigate={navigate}
          initialKeywords={savedSearch?.keywords ?? []}
          initialMatch={savedSearch?.match ?? "by-kind"}
          {...(historyStorage === undefined ? {} : { historyStorage })}
          onSaveSearch={
            saveSearch === undefined
              ? undefined
              : async (name, keywords, match) => {
                  const outcome = await saveSearch(loaded.state.projectName, name, keywords, match);
                  if (outcome.kind === "saved") onReloaded?.();
                  return outcome;
                }
          }
        />
      );
    }
  }
}
