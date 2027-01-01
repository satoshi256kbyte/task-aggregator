// 更新と全部取り直しを、要求の中で待たずに裏で進める(docs/全体構成.md「更新」、research R6)。
// 1プロセスなので、更新の様子はメモリの中だけに持つ。コンテナを止めたら消える。
import type { RefreshStatus } from "../core/messages";
import type { SourceErrorKind } from "../core/errors";

export interface RefreshWorkResult {
  /** 控えの課題が変わったか。`fetchedAt` だけの変化では false */
  changed: boolean;
  failed: { sourceKey: string; kind: SourceErrorKind }[];
}

export interface RefreshWork {
  /** その回の取得元の数 */
  total: number;
  /** 取得元が1つ終わるたびに `progress` を呼ぶ */
  run(progress: () => void): Promise<RefreshWorkResult>;
}

export interface RefreshJobDeps {
  now(): Date;
  /** 起動したときの `generation`。開き直した画面と比べるのは、増えたかどうかだけ */
  initialGeneration: number;
  /** 想定していない例外。ログは呼び出し側が消す仕組みを通す */
  onUnexpected?(error: unknown): void;
}

export class RefreshJob {
  private current: RefreshStatus;
  private running: Promise<void> = Promise.resolve();

  constructor(private readonly deps: RefreshJobDeps) {
    this.current = {
      running: false,
      done: 0,
      total: 0,
      generation: deps.initialGeneration,
      finishedAt: null,
      failed: [],
    };
  }

  status(): RefreshStatus {
    return { ...this.current, failed: this.current.failed.map((f) => ({ ...f })) };
  }

  /** 始めたら true。更新中なら、何もせずに false(更新と全部取り直しで共有する) */
  start(work: RefreshWork): boolean {
    if (this.current.running) return false;
    this.current = { ...this.current, running: true, done: 0, total: work.total, failed: [] };
    this.running = this.run(work);
    return true;
  }

  /** 控えの課題を、更新以外で変えたときに、画面の描き直しの確認のために `generation` を 1 増やす */
  markChanged(): void {
    this.current = { ...this.current, generation: this.current.generation + 1 };
  }

  /** いまの処理が終わると解決する。止めるときに、書きかけの控えを残さないため */
  whenIdle(): Promise<void> {
    return this.running;
  }

  private async run(work: RefreshWork): Promise<void> {
    let result: RefreshWorkResult = { changed: false, failed: [] };
    try {
      result = await work.run(() => {
        this.current = { ...this.current, done: Math.min(this.current.done + 1, work.total) };
      });
    } catch (error) {
      // 例外の文には、URL やトークンが入ることがある。様子には入れず、ログへ渡すだけにする
      this.deps.onUnexpected?.(error);
    }
    this.current = {
      ...this.current,
      running: false,
      generation: this.current.generation + (result.changed ? 1 : 0),
      finishedAt: this.deps.now().toISOString(),
      failed: result.failed.map((f) => ({ ...f })),
    };
  }
}
