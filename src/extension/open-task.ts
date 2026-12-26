// 課題を元のサービスで開く(FR-009、SC-008)。Webview から受けるのは id だけで、URL は控えから引く。
// vscode に依存せず、ブラウザで開く処理は引数で受ける(ユニットテストできるように)。
import type { ResolvedSource } from "../config/settings";
import { resolveOpenableUrl } from "../core/open-url";
import type { CacheFile } from "../core/types";

/** 開いてよいときだけ open を呼ぶ。開けない id は何もしない */
export async function openTask(
  id: string,
  sources: readonly ResolvedSource[],
  cache: CacheFile,
  open: (url: string) => PromiseLike<unknown>,
): Promise<void> {
  const url = resolveOpenableUrl(id, sources, cache);
  if (url !== null) await open(url);
}
