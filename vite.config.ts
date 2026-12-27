import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// 画面の成果物は dist/web/ に出す。サーバー(esbuild)は、これを静的ファイルとして配る(docs/技術スタック.md)。
export default defineConfig({
  root: "src/web",
  plugins: [preact()],
  // アイコンは data: に埋めず、同一オリジンのファイルとして配る(docs/セキュリティ.md「CSP」の img-src)
  build: { outDir: "../../dist/web", emptyOutDir: true, assetsInlineLimit: 0 },
});
