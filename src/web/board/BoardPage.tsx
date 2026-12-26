// 課題の画面(docs/画面構成.md「課題の画面」)。開いただけでは外へ通信せず、サーバーの控えを見せる。
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { defaultRange, inRange } from "../../core/date-range";
import type { DateRange as Range } from "../../core/date-range";
import type { BoardState, BoardTask, RefreshStatus as Status } from "../../core/messages";
import type { Service } from "../../core/types";
import { initialFilter, lastRefreshed, visibleSources } from "../../core/view-state";
import type { ViewFilter } from "../../core/view-state";
import type { BoardApi, BoardQuery } from "./api";
import { httpBoardApi, queryString } from "./api";
import { DateRange } from "./DateRange";
import { Problems } from "./Problems";
import { RefreshStatus } from "./RefreshStatus";
import { SERVICE_NAMES } from "./labels";
import { TaskList } from "./TaskList";

const SERVICE_ORDER: readonly Service[] = ["backlog", "github", "gitlab"];

type Loaded =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "failed" }
  | { kind: "ready"; state: BoardState };

export interface BoardPageProps {
  query: BoardQuery;
  /** ブラウザーの地域の今日(YYYY-MM-DD) */
  today: string;
  api?: BoardApi;
  /** 更新中のあいだ、更新の様子を問い合わせる間隔(ミリ秒) */
  pollMs?: number;
  /** 更新のあとで state を読み直した。ナビゲーションの失敗の印を新しくするため */
  onReloaded?: () => void;
}

const POLL_MS = 2000;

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
  today: string;
  status: Status;
  pending: boolean;
  postponed: boolean;
  onRefresh: () => void;
  onRefetch: () => void;
  onRedraw: () => void;
  onPostpone: () => void;
}

function Board({
  state,
  today,
  status,
  pending,
  postponed,
  onRefresh,
  onRefetch,
  onRedraw,
  onPostpone,
}: BoardProps) {
  const initial = useMemo(() => defaultRange(today), [today]);
  const [range, setRange] = useState<Range>(initial);
  const [filter, setFilter] = useState<ViewFilter>(() => initialFilter(state.scope, state.sources));

  const sources = visibleSources(state.sources, filter);
  const shown = state.tasks.filter((task) => inFilter(task, filter));
  const tasks = shown.filter((task) => inRange(task, range));
  const fetchedAt = lastRefreshed(sources);
  const neverFetched = sources.length > 0 && sources.every((s) => s.fetchedAt === null);

  return (
    <section aria-labelledby="board-title" class="board">
      <header class="board-bar">
        <h2 id="board-title">{state.projectName}</h2>
        <button type="button" class="refresh" disabled={status.running} onClick={onRefresh}>
          更新
        </button>
        {/* 見せている範囲にかかわらず、全部の案件を取り直す。そのことを文で示す(設計 PR #82) */}
        <button type="button" class="refetch" disabled={status.running} onClick={onRefetch}>
          全部の案件を取り直す
        </button>
        <RefreshStatus
          status={status}
          pending={pending}
          postponed={postponed}
          sources={state.sources}
          onRedraw={onRedraw}
          onPostpone={onPostpone}
        />
        <ServiceToggles state={state} filter={filter} onChange={setFilter} />
        <DateRange range={range} initial={initial} onChange={setRange} />
        <p class="last-refreshed">
          {fetchedAt === null ? "未取得の取得元があります" : `最終更新: ${fetchedAt}`}
        </p>
      </header>
      <Problems sources={sources} />
      {neverFetched && shown.length === 0 ? (
        <p class="empty">課題がまだありません。更新を押してください。</p>
      ) : tasks.length === 0 ? (
        <p class="empty">この範囲にかかる課題はありません。日付の範囲を動かしてください。</p>
      ) : (
        <TaskList tasks={tasks} />
      )}
    </section>
  );
}

export function BoardPage({
  query,
  today,
  api = httpBoardApi,
  pollMs = POLL_MS,
  onReloaded,
}: BoardPageProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const [status, setStatus] = useState<Status | null>(null);
  const [pending, setPending] = useState(false);
  const [postponed, setPostponed] = useState(false);
  // いま描いている state の generation。終わったときに増えていれば、描き直すかを確かめる
  const shown = useRef(0);
  // 範囲は key(クエリの文字)で比べる。query のオブジェクトは描くたびに作り直されるため
  const key = queryString(query);

  const load = useCallback(
    (onReady?: (state: BoardState) => void) => {
      void api.state(query).then((outcome) => {
        if (outcome.kind !== "ok") {
          setLoaded(outcome);
          return;
        }
        setLoaded({ kind: "ready", state: outcome.state });
        onReady?.(outcome.state);
      });
    },
    // query の中身が同じなら作り直さない。key はクエリの文字
    [key, api],
  );

  useEffect(() => {
    setLoaded({ kind: "loading" });
    load((state) => {
      shown.current = state.refresh.generation;
      setStatus(state.refresh);
      setPending(false);
      setPostponed(false);
    });
  }, [load]);

  const redraw = useCallback(() => {
    load((state) => {
      shown.current = state.refresh.generation;
      setStatus(state.refresh);
      setPending(false);
      setPostponed(false);
      onReloaded?.();
    });
  }, [load, onReloaded]);

  // 更新中のあいだだけ問い合わせ、終わったら止める(ほかのタブで始めた更新も、これで分かる)
  const running = status?.running === true;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      void api.status().then((next) => {
        if (next === null) return;
        setStatus(next);
        if (next.running) return;
        if (next.generation > shown.current) {
          setPending(true);
          setPostponed(false);
        } else {
          // 課題が変わらなければ確かめず、最終更新とエラーだけを新しくする
          redraw();
        }
      });
    }, pollMs);
    return () => {
      clearInterval(timer);
    };
  }, [running, api, pollMs, redraw]);

  const begin = (start: () => ReturnType<BoardApi["refresh"]>) => {
    void start().then((outcome) => {
      if (outcome.kind === "started") setStatus(outcome.status);
      // ほかのタブの更新中なら、その様子を問い合わせる
      else if (outcome.kind === "busy" && status !== null) setStatus({ ...status, running: true });
    });
  };

  switch (loaded.kind) {
    case "loading":
      return <p>読み込んでいます。</p>;
    case "not-found":
      return <p role="alert">案件か取得元が見つかりません。案件の一覧から選び直してください。</p>;
    case "failed":
      return <p role="alert">課題を読めませんでした。ページを開き直してください。</p>;
    case "ready":
      return (
        <Board
          key={key}
          state={loaded.state}
          today={today}
          status={status ?? loaded.state.refresh}
          pending={pending}
          postponed={postponed}
          onRefresh={() => {
            begin(() => api.refresh(query));
          }}
          onRefetch={() => {
            begin(() => api.refetch());
          }}
          onRedraw={redraw}
          onPostpone={() => {
            setPostponed(true);
          }}
        />
      );
  }
}
