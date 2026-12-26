// 全部取り直しの続きの位置(`next`)の形。JSON の控えと SQLite の控えで、同じ決まりを使う(docs/データ構造.md)。

/**
 * REST のページの番号。1 以上の整数を表す文字列だけ。
 * 1回に取るのは20ページまでだが、続きの位置は回を重ねると20を超えるので、上限は置かない
 */
const isPageNumber = (value: string): boolean => /^[1-9]\d*$/.test(value);

/** GitHub Projects の取得元(GraphQL)。続きは endCursor で、空でない文字列 */
const PROJECTS_KEY = /^(?:[A-Z0-9_]{1,32}@)?github:.+\/(?:orgs|users)\/[^/]+\/projects\/\d+$/;

export function isValidNext(sourceKey: string, next: string): boolean {
  if (PROJECTS_KEY.test(sourceKey)) return next !== "";
  return isPageNumber(next);
}
