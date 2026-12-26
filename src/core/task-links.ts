// 課題のリンクを Markdown の `[題名](URL)` の形にする(docs/機能-課題のリンクのコピー.md、docs/画面構成.md)。
// URL は、サーバーが検査した `openUrl` をそのまま使い、ここで作らない。

/** リンクの文字の中で意味を持つ `\`、`[`、`]` を逃がし、改行は空白にして1行にする */
function escapeTitle(title: string): string {
  return title.replace(/\r\n|\r|\n/g, " ").replace(/[\\[\]]/g, (c) => `\\${c}`);
}

/** 括弧や空白のある URL は `<>` で囲む。囲まないと、閉じ括弧でリンクが途中で切れるため */
function linkDestination(url: string): string {
  return /[()\s]/.test(url) ? `<${url}>` : url;
}

export function markdownLink(title: string, url: string): string {
  return `[${escapeTitle(title)}](${linkDestination(url)})`;
}

export interface LinkSource {
  title: string;
  openUrl?: string;
}

export interface LinkListResult {
  /** `- [題名](URL)` を1件1行で、渡した順に並べたもの */
  text: string;
  copied: number;
  /** `openUrl` がなく、入れなかった数 */
  skipped: number;
}

export function linkList(tasks: readonly LinkSource[]): LinkListResult {
  const lines: string[] = [];
  let skipped = 0;
  for (const task of tasks) {
    if (task.openUrl === undefined) skipped += 1;
    else lines.push(`- ${markdownLink(task.title, task.openUrl)}`);
  }
  return { text: lines.join("\n"), copied: lines.length, skipped };
}
