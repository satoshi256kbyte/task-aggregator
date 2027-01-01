// 親子関係が同じ取得元の課題どうしかを、課題の id の形から確かめる(docs/データ構造.md「課題の親子関係」)。

/**
 * 課題の id から、番号を除いた取得元の部分を取り出す。GitHub と GitLab は最後の `#` の前、
 * Backlog は最後の `-` の前(プロジェクトのキーまで)。どちらもなければ全体を使う。
 */
export function sourceOfId(id: string): string {
  const hash = id.lastIndexOf("#");
  if (hash >= 0) return id.slice(0, hash);
  const dash = id.lastIndexOf("-");
  return dash >= 0 ? id.slice(0, dash) : id;
}

/** 親として使えるか。自分自身ではなく、同じサービス・同じ取得元の課題の id だけ */
export function isSameSourceParent(childId: string, parentId: string): boolean {
  return parentId !== childId && sourceOfId(parentId) === sourceOfId(childId);
}
