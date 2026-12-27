// サービスと種類の2つの印(docs/画面構成.md「課題の画面」)。画像は同梱のファイルだけで、CSS から読む。
// 色や形だけに頼らないよう、名前を title と aria-label に持つ。クラスと文字は固定の表から選ぶ。
import type { BoardTask } from "../../core/messages";
import { KIND_NAMES, SERVICE_NAMES } from "./labels";

export function TaskIcons({ task }: { task: Pick<BoardTask, "service" | "kind"> }) {
  const name = `${SERVICE_NAMES[task.service]} の${KIND_NAMES[task.kind]}`;
  const kindClass = task.kind === "issue" ? "issues" : "git-pull-request";
  return (
    <>
      <span class={`icon-service ${task.service}`} role="img" title={name} aria-label={name}>
        {/* Backlog はロゴを使わず、文字で出す(ヌーラボのロゴの決まりのため) */}
        {task.service === "backlog" ? "Backlog" : null}
      </span>
      <span class={`icon-kind ${kindClass}`} role="img" title={name} aria-label={name} />
    </>
  );
}
