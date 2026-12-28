// 「読み取り専用の検査」。外部サービスには読み取りだけを送る(constitution II)。
// 書き込み系の呼び出しを、正規表現のセレクターで CI の専用の手順で止める。書き方の検査(eslint.config.js)とは分けている。
const tseslint = require("typescript-eslint");

const noWrite = [
  {
    selector: "Literal[value=/^(PUT|PATCH|DELETE)$/i]",
    message: "書き込み系の HTTP メソッドは使えません(constitution II)。",
  },
  {
    selector: "Literal[value=/\\bmutation\\b/i], TemplateElement[value.raw=/\\bmutation\\b/i]",
    message: "GraphQL の mutation は使えません(constitution II)。",
  },
  {
    selector: "ImportDeclaration[source.value=/^(node:)?https?$/]",
    message: "通信は src/adapters/http.ts の requestJson だけを使います。",
  },
  {
    selector: "NewExpression[callee.name=/^(XMLHttpRequest|WebSocket)$/]",
    message: "通信は src/adapters/http.ts の requestJson だけを使います。",
  },
];
const noFetch = {
  selector: "CallExpression[callee.name='fetch']",
  message: "fetch は src/adapters/http.ts だけで使います。",
};
const noPost = {
  selector: "Property[key.name='method'][value.value=/^(?!GET$)/]",
  message:
    "GET 以外のメソッドは、GraphQL の query を送る github-projects.ts、gitlab.ts、review-github.ts、review-gitlab.ts だけで使えます。",
};

// ブラウザの画面(src/web)は、外部サービスではなく、同じサーバーの /api だけを呼ぶ(docs/画面構成.md「HTTP API」)。
// 設定の保存に PUT を使うので、書き込み系のメソッドの決まりは当てず、代わりに fetch の宛先を /api/ で始まる文字列に限る。
// 範囲のクエリを付けるため、先頭が /api/ の固定の文字で始まるテンプレート文字列も受け付ける(ホストは変えられない)。
const webFetchOnlyOwnApi = {
  selector:
    "CallExpression[callee.name='fetch']:not([arguments.0.type='Literal'][arguments.0.value=/^\\/api\\//]):not([arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.raw=/^\\/api\\/[a-z-]+(?:\\/[a-z0-9_-]+)*\\/?(?:\\?|$)/])",
  message:
    "画面の fetch は、同じサーバーの /api/ だけを呼びます(外部サービスへは呼ばない。constitution II)。",
};
const webNoWrite = noWrite.filter((rule) => !rule.selector.includes("PUT|PATCH|DELETE"));

module.exports = tseslint.config(
  { files: ["src/**/*.ts", "src/**/*.tsx"], languageOptions: { parser: tseslint.parser } },
  {
    files: ["src/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch, noPost] },
  },
  {
    files: ["src/adapters/http.ts"],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noPost] },
  },
  {
    // GraphQL の query だけを送る。mutation は noWrite が止める
    files: [
      "src/adapters/github-projects.ts",
      "src/adapters/gitlab.ts",
      "src/adapters/review-github.ts",
      "src/adapters/review-gitlab.ts",
    ],
    rules: { "no-restricted-syntax": ["error", ...noWrite, noFetch] },
  },
  {
    files: ["src/web/**/*.ts", "src/web/**/*.tsx"],
    rules: { "no-restricted-syntax": ["error", ...webNoWrite, webFetchOnlyOwnApi] },
  },
);
