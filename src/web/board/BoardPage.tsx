// 課題の画面(docs/画面構成.md「課題の画面」)。開いただけでは外へ通信せず、サーバーの控えを見せる。
import { useEffect, useMemo, useState } from "preact/hooks";
import { defaultRange, inRange } from "../../core/date-range";
import type { DateRange as Range } from "../../core/date-range";
import type { BoardState, BoardTask } from "../../core/messages";
import type { Service } from "../../core/types";
import { initialFilter, lastRefreshed, visibleSources } from "../../core/view-state";
import type { ViewFilter } from "../../core/view-state";
import type { BoardApi, BoardQuery } from "./api";
import { httpBoardApi, queryString } from "./api";
import { DateRange } from "./DateRange";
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

function Board({ state, today }: { state: BoardState; today: string }) {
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
        <ServiceToggles state={state} filter={filter} onChange={setFilter} />
        <DateRange range={range} initial={initial} onChange={setRange} />
        <p class="last-refreshed">
          {fetchedAt === null ? "未取得の取得元があります" : `最終更新: ${fetchedAt}`}
        </p>
      </header>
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

export function BoardPage({ query, today, api = httpBoardApi }: BoardPageProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  // 範囲は key(クエリの文字)で比べる。query のオブジェクトは描くたびに作り直されるため
  const key = queryString(query);

  useEffect(() => {
    let active = true;
    setLoaded({ kind: "loading" });
    void api.state(query).then((outcome) => {
      if (!active) return;
      setLoaded(outcome.kind === "ok" ? { kind: "ready", state: outcome.state } : outcome);
    });
    return () => {
      active = false;
    };
  }, [key, api]);

  switch (loaded.kind) {
    case "loading":
      return <p>読み込んでいます。</p>;
    case "not-found":
      return <p role="alert">案件か取得元が見つかりません。案件の一覧から選び直してください。</p>;
    case "failed":
      return <p role="alert">課題を読めませんでした。ページを開き直してください。</p>;
    case "ready":
      return <Board key={key} state={loaded.state} today={today} />;
  }
}
