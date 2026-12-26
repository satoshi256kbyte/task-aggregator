import type { Issue } from "./issues";

/** 項目の横に出す理由。文字として入れる */
export function IssueNote({ issue }: { issue: Issue | undefined }) {
  if (issue === undefined) return null;
  return (
    <span id={issue.id} class="field-issue">
      {issue.text}
    </span>
  );
}
