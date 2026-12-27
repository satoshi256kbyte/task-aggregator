// ExTester で、本物の VS Code に .vsix を入れて E2E を動かす。
// 先に `pnpm run package` で .vsix を作っておく。Linux では xvfb-run の中で動かす。画面は 1280x1024 以上にする(小さいと、サイドバーの案件が画面の外に出て選べない)。
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { ExTester, ReleaseQuality } from "vscode-extension-tester";

const VSCODE_VERSION = "1.100.0";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const storage = path.join(root, "test-resources");

// 偽の API に送る、テスト用の値。本物のトークンではない
process.env["TMT_BACKLOG_TOKEN"] = "e2e-backlog-token";
process.env["TMT_GITHUB_TOKEN"] = "e2e-github-token";
process.env["TMT_GITLAB_TOKEN"] = "e2e-gitlab-token";
process.env["TMT_EMPTY_TOKEN"] = "";
// 案件のキー ACME の案件だけが使う(元の名前に _ACME を付けた名前)
process.env["TMT_GITHUB_TOKEN_ACME"] = "e2e-github-token-acme";

const tester = new ExTester(storage, ReleaseQuality.Stable, path.join(storage, "extensions"));
await tester.downloadCode(VSCODE_VERSION);
await tester.downloadChromeDriver(VSCODE_VERSION);
await tester.installVsix({ vsixFile: path.join(root, "task-multi-tracker.vsix") });

// 守りの E2E(guards)は、途中で VS Code を別のフォルダで開き直す。
// 同じ VS Code で動かすと、後に続くシナリオの E2E が画面を見失うため、別の回に分けて最後に動かす。
// 使い方: node test/e2e/run.mjs scenarios | guards | folders | untrusted
// フォルダーを開き直す E2E は、別の回に分ける(scenarios から外す)
const FOLDER_TESTS = new Set([
  "view-projects-of-a-folder.test.js",
  "ignore-projects-of-an-untrusted-folder.test.js",
  "confirm-a-new-token-destination.test.js",
  "ignore-csv-of-an-untrusted-folder.test.js",
]);
const scenarioFiles = ["view-project-tasks", "match-assignees", "refresh-project-tasks"].flatMap(
  (dir) =>
    readdirSync(path.join(root, "out/e2e/test/e2e", dir))
      .filter((name) => name.endsWith(".test.js") && !FOLDER_TESTS.has(name))
      .sort()
      .map((name) => `out/e2e/test/e2e/${dir}/${name}`),
);
const SUITES = {
  // 表示、更新、全部取り直し、元の課題を開くのシナリオは、Web の E2E(test/e2e-web/)へ移した(013)
  // 見せ方の切り替えのシナリオも、Web の E2E へ移した(014)
  scenarios: scenarioFiles,
  guards: ["out/e2e/test/e2e/guards/*.test.js"],
  // 信頼しているフォルダー(settings.json は信頼の確認を切ってある)でワークスペースの設定を読む回
  folders: [
    "out/e2e/test/e2e/view-project-tasks/view-projects-of-a-folder.test.js",
    "out/e2e/test/e2e/refresh-project-tasks/confirm-a-new-token-destination.test.js",
    "out/e2e/test/e2e/edit-settings/save-settings-to-the-folder.test.js",
    "out/e2e/test/e2e/edit-settings/switch-the-save-target.test.js",
  ],
  // 信頼の確認を入れた回。信頼していないフォルダー(制限モード)を確かめる
  untrusted: [
    "out/e2e/test/e2e/view-project-tasks/ignore-projects-of-an-untrusted-folder.test.js",
    "out/e2e/test/e2e/edit-settings/refuse-folder-save-when-untrusted.test.js",
    "out/e2e/test/e2e/refresh-project-tasks/ignore-csv-of-an-untrusted-folder.test.js",
  ],
};
const suite = process.argv[2] ?? "scenarios";
const files = SUITES[suite];
if (files === undefined) {
  process.stderr.write(`知らない回です: ${suite}\n`);
  process.exit(2);
}

// CSV の取得元の場所は、リポジトリの置き場所によるので、起動のたびに絶対パスを入れた設定を作る
const escaped = (dir) => JSON.stringify(path.join(root, dir)).slice(1, -1);
const baseSettings = readFileSync(path.join(root, "test/e2e/settings.json"), "utf8")
  .replaceAll("@CSV_DIR@", escaped("test/fixtures/csv"))
  .replaceAll("@CSV_E2E_DIR@", escaped("test/fixtures/csv-e2e"))
  .replaceAll("@CSV_TMP_DIR@", escaped("test-resources/csv-tmp"));
mkdirSync(storage, { recursive: true });
let settingsFile = path.join(storage, "settings-scenarios.json");
writeFileSync(settingsFile, baseSettings);
// CSV の案件は、案件が多いと画面の外に出て選べないので、入れない(CSV の E2E は Web へ移した)
const CSV_PROJECT = /^案件CSV/;
{
  const base = JSON.parse(baseSettings);
  base["taskMultiTracker.projects"] = base["taskMultiTracker.projects"].filter(
    (p) => !CSV_PROJECT.test(p.name),
  );
  writeFileSync(settingsFile, JSON.stringify(base));
}
if (suite === "untrusted") {
  // 信頼の確認を入れ、起動時の確認の画面を出さない(制限モードのまま始める)
  const base = JSON.parse(baseSettings);
  base["security.workspace.trust.enabled"] = true;
  base["security.workspace.trust.startupPrompt"] = "never";
  settingsFile = path.join(storage, "settings-untrusted.json");
  writeFileSync(settingsFile, JSON.stringify(base));
}

const code = await tester.runTests(files, {
  vscodeVersion: VSCODE_VERSION,
  settings: settingsFile,
  config: path.join(root, "test/e2e/.mocharc.json"),
  cleanup: true,
  resources: [],
});
process.exit(code);
