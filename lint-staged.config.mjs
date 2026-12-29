// 検査だけを動かし、直さない(--write をしない)。ステージ済みの内容と違うファイルを作らないため。
// 型検査はファイルごとに分けられないので、関数にして、ファイル名を渡さずに1回だけ動かす。
export default {
  "*": "prettier --check --ignore-unknown",
  "*.{ts,tsx,js,mjs}": ["eslint --no-warn-ignored", () => "tsc --noEmit"],
  "*.md": "markdownlint-cli2",
};
