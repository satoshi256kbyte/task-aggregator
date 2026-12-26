import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, json, makeApp } from "./support";
import type { TestApp } from "./support";

const TOKEN = "dummy-token-value-for-test-0001";

let t: TestApp | undefined;
afterEach(() => {
  t?.close();
});

describe("トークンの値の行き先", () => {
  it("保存、読み出し、エラーを起こしても、DB のファイル、応答、ログのどこにも、値がない", async () => {
    const app = makeApp({ env: { GITHUB_TOKEN: TOKEN } });
    t = app;
    const responses: string[] = [];
    const take = async (res: Response): Promise<void> => {
      responses.push(await res.text());
    };

    await take(
      await t.app.request(
        `${BASE}/api/settings`,
        json({
          revision: 0,
          projects: [{ name: "A", sources: ["https://github.com/o/r"] }],
          credentials: [{ urlPrefix: "https://github.com/o/", tokenEnv: "GITHUB_TOKEN" }],
          members: [],
        }),
      ),
    );
    await take(await t.app.request(`${BASE}/api/settings`));
    await take(await t.app.request(`${BASE}/api/env-presence`));
    await take(await t.app.request(`${BASE}/api/settings`, json({ revision: 5, projects: 1 })));
    t.db.pragma("wal_checkpoint(TRUNCATE)");

    const files = readdirSync(t.dir)
      .filter((name) => name.startsWith("app.db"))
      .map((name) => readFileSync(join(app.dir, name)).toString("latin1"));
    expect(files.length).toBeGreaterThan(0);
    for (const content of [...files, ...responses, ...t.lines]) {
      expect(content).not.toContain(TOKEN);
    }
    expect(responses[1]).toContain("GITHUB_TOKEN");
  });
});
