import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { unique } from "../edit-settings/support";
import { FAKE_PORTS } from "../env";
import {
  fakeServices,
  githubIssue,
  NO_PULLS,
  openBoard,
  putProjects,
  refreshAndRedraw,
  titles,
} from "../board-support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

test.describe("refresh-project-tasks/stop-before-all-changes-arrive", () => {
  test("1回で取れるページの上限に届くと、取れた分だけが新しくなり、取りきれていないことが伝わる", async ({
    page,
    request,
  }) => {
    const project = unique("上限");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/many/issues?")) {
        const page = Number(new URL(req.url, "http://x").searchParams.get("page") ?? "1");
        const next = `http://127.0.0.1:${String(FAKE_PORTS.github)}/repos/org/many/issues?page=${String(page + 1)}`;
        return {
          status: 200,
          headers: { link: `<${next}>; rel="next"` },
          body: [githubIssue("org/many", page, `課題 ${String(page)}`)],
        };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/many"] }]);
    await openBoard(page, project);
    await refreshAndRedraw(page);
    expect(await titles(page)).toHaveLength(20);
    expect(api.count((r) => r.url.startsWith("/repos/org/many/issues?"))).toBe(20);
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText(
      "取りきれていません",
    );
  });
});
