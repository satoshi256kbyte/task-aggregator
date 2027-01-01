// 課題の画面から設定の画面へ渡す、名寄せの一時データ(docs/画面構成.md「課題の画面」「設定の画面」)。
// ブラウザーの外へは出さない。表記は、URL、ログ、エラーの文に入れない。
import type { AssigneeChoice } from "./assignee";
import { MAX_ITEMS, MAX_STRING } from "./settings-messages";

/** 同じタブの sessionStorage に置くときの名前 */
export const NAME_MATCHING_STORAGE_KEY = "task-multi-tracker:name-matching";

/**
 * 受け渡す種類。今回は担当者だけ。
 * マイルストーン(Issue #86)は、ここへ足す。形(version、kind、spellings)は変えない
 */
export const HANDOFF_KINDS = ["assignee"] as const;
export type HandoffKind = (typeof HANDOFF_KINDS)[number];

export interface NameMatchingHandoff {
  version: 1;
  kind: HandoffKind;
  spellings: string[];
}

export type HandoffReading =
  { kind: "none" } | { kind: "invalid" } | { kind: "ok"; handoff: NameMatchingHandoff };

/** 選択の同一性。表示名が同じでも、表記の集合が違えば別の選択肢にする(表記を混ぜないため) */
export function choiceKey(choice: AssigneeChoice): string {
  return [choice.displayName, ...choice.spellings].join("\u0000");
}

/** 選んだ表示名の表記を、選んだ順に、重複なし、空なしで集める */
export function collectSpellings(choices: readonly AssigneeChoice[]): string[] {
  const seen = new Set<string>();
  for (const choice of choices) {
    for (const spelling of choice.spellings) if (spelling !== "") seen.add(spelling);
  }
  return [...seen];
}

export function serializeHandoff(handoff: NameMatchingHandoff): string {
  return JSON.stringify(handoff);
}

function isKind(value: unknown): value is HandoffKind {
  return HANDOFF_KINDS.some((kind) => kind === value);
}

/** 外から来た文字を検査する。値は、結果にもエラーにも入れない */
export function parseHandoff(raw: string | null): HandoffReading {
  if (raw === null) return { kind: "none" };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { kind: "invalid" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { kind: "invalid" };
  }
  const record = value as Record<string, unknown>;
  const spellings = record["spellings"];
  if (record["version"] !== 1 || !isKind(record["kind"]) || !Array.isArray(spellings)) {
    return { kind: "invalid" };
  }
  const texts = spellings as unknown[];
  const valid =
    texts.length >= 1 &&
    texts.length <= MAX_ITEMS &&
    texts.every((s) => typeof s === "string" && s !== "" && s.length <= MAX_STRING) &&
    new Set(texts).size === texts.length;
  if (!valid) return { kind: "invalid" };
  return {
    kind: "ok",
    handoff: { version: 1, kind: record["kind"], spellings: texts as string[] },
  };
}
