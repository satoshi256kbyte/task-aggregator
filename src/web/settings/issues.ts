// 保存を断られたとき(422)の理由を、項目の横に出すための部品。
// 理由の文は、間違いの種類(既存の IssueKind)ごとの固定の文から選ぶ。入力した値は入れない。
import type { ValidationIssue } from "../../core/messages";
import type { IssueKind } from "../../core/settings-messages";

const ISSUE_TEXT: Record<IssueKind, string> = {
  shape: "形が正しくありません",
  "id-duplicate": "同じ案件が2行あります",
  "id-unknown": "この案件はもうありません",
  "name-length": "名前は1〜100文字にしてください",
  "name-duplicate": "名前が重なっています",
  "key-format": "キーは英大文字、数字、_ で1〜32文字にしてください",
  "key-duplicate": "キーが重なっています",
  "sources-empty": "取得元を1つ以上入れてください",
  "url-shape": "URL の形が正しくありません",
  "service-required": "このホストでは、トークンの割り当てでサービスを選んでください",
  "csv-place": "CSV の場所が使えません(Backlog の URL だけ。コンテナの中の絶対パスで、末尾は .csv)",
  "service-unknown": "サービスが正しくありません",
  "prefix-format": "URL の頭の形が正しくありません(/ で終わる https:// の URL)",
  "prefix-duplicate": "URL の頭が重なっています",
  "env-format": "環境変数の名前は、英大文字、数字、_ だけにしてください",
  "accounts-empty": "表記を1つ以上入れてください",
  "account-blank": "表記が空です",
  "milestones-short": "名前を2つ以上入れてください",
  "milestone-duplicate": "この名前は、ほかの組か、この組の中にもあります",
};

const OTHER_TEXT: Record<string, string> = {
  "too-many": "行や文字が多すぎます",
};

export interface Issue {
  /** 入力欄の aria-describedby に入れる id */
  id: string;
  text: string;
}

export type IssueLookup = (path: string) => Issue | undefined;

/** `projects[1].sources[0]` を、id に使える文字にする */
export function issueId(path: string): string {
  return `issue-${path === "" ? "settings" : path.replace(/[^A-Za-z0-9]+/g, "-").replace(/-$/, "")}`;
}

export function issueText(code: string): string {
  return (
    (ISSUE_TEXT as Record<string, string>)[code] ?? OTHER_TEXT[code] ?? "保存できない値があります"
  );
}

/** 同じ場所に理由が2つあれば、最初のものを出す */
export function lookupIssues(errors: readonly ValidationIssue[]): IssueLookup {
  const byPath = new Map<string, Issue>();
  for (const error of errors) {
    if (!byPath.has(error.path))
      byPath.set(error.path, { id: issueId(error.path), text: issueText(error.code) });
  }
  return (path) => byPath.get(path);
}

/** 入力欄に付ける属性。理由があれば、理由の文と結び付ける */
export function describedBy(issue: Issue | undefined): {
  "aria-invalid"?: true;
  "aria-describedby"?: string;
} {
  return issue === undefined ? {} : { "aria-invalid": true, "aria-describedby": issue.id };
}
