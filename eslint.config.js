const js = require("@eslint/js");
const prettier = require("eslint-config-prettier");
const tseslint = require("typescript-eslint");

module.exports = tseslint.config(
  {
    ignores: [
      "dist/**",
      "out/**",
      "coverage/**",
      "reports/**",
      ".stryker-tmp/**",
      "test-resources/**",
      ".vscode-test/**",
      "node_modules/**",
      ".kiro/**",
      ".agents/**",
      ".specify/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
      },
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // この設定ファイルだけが CommonJS
    files: ["eslint.config.js", "eslint.readonly.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { require: "readonly", module: "writable", __dirname: "readonly" },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // MCP は読むだけ。控えと設定は、サーバーが渡す読む口(McpReader)から受け取る(docs/MCP.md「構成」)。
    // db の書く関数と adapters に届く道をなくすため、src/core/、src/config/、SDK、zod のほかは import させない
    files: ["src/mcp/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // 相対の import だけを見る。SDK の "@modelcontextprotocol/sdk/server/..." は止めない
              group: [
                "../adapters",
                "../adapters/*",
                "../db",
                "../db/*",
                "../server",
                "../server/*",
                "../extension/*",
                "../web/*",
                "../webview/*",
                "../storage/*",
              ],
              message:
                "src/mcp/ は読むだけ。src/core/、src/config/、SDK、zod だけを使い、控えと設定は McpReader から受け取る",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
