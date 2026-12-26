// 画面の枠。左に案件の一覧(ナビゲーション)、右に領域。文字は Preact が文字として入れる(HTML として解釈しない)。
import { useEffect, useState } from "preact/hooks";
import type { SettingsResponse } from "../core/messages";
import { NotFound } from "./NotFound";

type Loaded =
  { state: "loading" } | { state: "error" } | { state: "ready"; projectNames: string[] };

export interface AppProps {
  /** 開いている経路。`/` だけが画面の枠で、それ以外は「見つかりません」 */
  path: string;
  fetchSettings?: () => Promise<SettingsResponse>;
}

async function defaultFetchSettings(): Promise<SettingsResponse> {
  const res = await fetch("/api/settings");
  if (!res.ok) throw new Error("settings");
  return (await res.json()) as SettingsResponse;
}

export function App({ path, fetchSettings = defaultFetchSettings }: AppProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let active = true;
    fetchSettings().then(
      (settings) => {
        if (active)
          setLoaded({ state: "ready", projectNames: settings.projects.map((p) => p.name) });
      },
      () => {
        if (active) setLoaded({ state: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [fetchSettings]);

  return (
    <div class="layout">
      <nav aria-label="案件の一覧">
        <h1>Task Multi Tracker</h1>
        <h2>案件</h2>
        {loaded.state === "loading" && <p>読み込んでいます。</p>}
        {loaded.state === "error" && <p role="alert">設定を読めませんでした。</p>}
        {loaded.state === "ready" && loaded.projectNames.length === 0 && (
          <p>案件がまだありません。</p>
        )}
        {loaded.state === "ready" && loaded.projectNames.length > 0 && (
          <ul>
            {loaded.projectNames.map((name, index) => (
              <li key={index}>{name}</li>
            ))}
          </ul>
        )}
      </nav>
      <main>
        {path === "/" ? (
          <section aria-labelledby="board-title">
            <h2 id="board-title">課題</h2>
            <p>案件を選ぶと、課題がここに出ます。</p>
          </section>
        ) : (
          <NotFound />
        )}
      </main>
    </div>
  );
}
