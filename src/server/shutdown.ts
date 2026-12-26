// 停止の手順(research R4)。新しい接続を止め、WAL を畳み、DB を閉じて、終了コード 0 で終わる。
// 時間内に終わらなければ、終了コード 1 で終わる。信号が2回来ても、手順は1回だけ。
export interface ShutdownDeps {
  /** 新しい接続を止め、残りの要求が終わるまで待つ */
  closeServer: () => Promise<void>;
  db: { pragma: (sql: string) => unknown; close: () => unknown };
  timeoutMs: number;
  log: (message: string) => void;
}

export type Shutdown = () => Promise<number>;

export function createShutdown(deps: ShutdownDeps): Shutdown {
  let running: Promise<number> | undefined;
  return () => {
    running ??= run(deps);
    return running;
  };
}

async function run(deps: ShutdownDeps): Promise<number> {
  const steps = async (): Promise<number> => {
    await deps.closeServer();
    deps.db.pragma("wal_checkpoint(TRUNCATE)");
    deps.db.close();
    return 0;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<number>((resolve) => {
    timer = setTimeout(() => {
      deps.log("停止の手順が時間内に終わりませんでした");
      resolve(1);
    }, deps.timeoutMs);
  });
  try {
    return await Promise.race([steps(), timeout]);
  } catch (error) {
    deps.log(`停止の手順に失敗しました: ${error instanceof Error ? error.name : "error"}`);
    return 1;
  } finally {
    clearTimeout(timer);
  }
}
