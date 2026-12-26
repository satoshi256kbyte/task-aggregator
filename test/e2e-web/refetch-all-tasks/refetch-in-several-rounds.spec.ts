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
  titles,
} from "../board-support";
import { refetchAndRedraw } from "./support";

let api: FakeApi;
test.afterEach(async () => {
  await api.close();
});

const PAGES = 25;

test.describe("refetch-all-tasks/refetch-in-several-rounds", () => {
  test("1回で取りきれないときは続きを覚え、もう一度押すと続きから取り、最後には全部が並ぶ", async ({
    page,
    request,
  }) => {
    const project = unique("何回か");
    api = await fakeServices((req) => {
      if (req.url.startsWith("/repos/org/big/issues?")) {
        const n = Number(new URL(req.url, "http://x").searchParams.get("page") ?? "1");
        const next = `http://127.0.0.1:${String(FAKE_PORTS.github)}/repos/org/big/issues?page=${String(n + 1)}`;
        return {
          status: 200,
          ...(n < PAGES ? { headers: { link: `<${next}>; rel="next"` } } : {}),
          body: [githubIssue("org/big", n, `課題 ${String(n).padStart(2, "0")}`)],
        };
      }
      if (req.url.includes("/issues/comments")) return { status: 200, body: [] };
      if (req.url === "/graphql") return NO_PULLS;
      return undefined;
    });
    await putProjects(request, [{ name: project, sources: ["https://github.com/org/big"] }]);
    await openBoard(page, project);

    await refetchAndRedraw(page);
    expect(await titles(page)).toHaveLength(20);
    await expect(page.getByRole("list", { name: "取得元の知らせ" })).toContainText(
      "取りきれていません",
    );

    await refetchAndRedraw(page);
    expect((await titles(page)).sort()).toEqual(
      Array.from({ length: PAGES }, (_, i) => `課題 ${String(i + 1).padStart(2, "0")}`),
    );
    const second = api.requests.filter((r) => r.url.startsWith("/repos/org/big/issues?")).slice(20);
    expect(new URL(second[0]?.url ?? "", "http://x").searchParams.get("page")).toBe("20");
  });
});
