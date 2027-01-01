import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { titles } from "../board-support";
import { keywordTexts, pickKeyword, searchBox } from "../filter-tasks/search-support";
import { callTool, connectMcp, titlesOf } from "../read-with-mcp/support";
import { openMilestoneProject, startMilestoneFake } from "./support";

let api: FakeApi;
let client: Client | undefined;
test.afterEach(async () => {
  await client?.close();
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにする
test.describe("match-milestones/filter-by-group", () => {
  test("検索ボックスの候補には組の題が1つ出て、元の名前は出ない。選ぶと、組に入ったどのマイルストーンの課題も並ぶ。元の名前はポインターで見られる", async ({
    page,
    request,
  }) => {
    api = await startMilestoneFake();
    await openMilestoneProject(page, request, "組で絞る", [
      { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
    ]);
    const before = api.count();

    await searchBox(page).fill("v1");
    const options = page.getByRole("listbox", { name: "候補" }).getByRole("option");
    // 組の題と、組に入っていない元の名前(題名だけの課題の「v1.2」は、組の題と同じ文字なので1つ)
    await expect(options).toHaveText(["マイルストーン: v1.2"]);
    await expect(options.first()).toHaveAttribute("title", "v1.2 リリース、release-1.2");
    await searchBox(page).fill("release");
    await expect(page.getByRole("listbox", { name: "候補" })).toHaveCount(0);
    await searchBox(page).fill("v2");
    await expect(options).toHaveText(["マイルストーン: v2.0"]);

    await pickKeyword(page, "v1", "マイルストーン: v1.2");
    expect(await keywordTexts(page)).toEqual(["マイルストーン: v1.2"]);
    expect(await titles(page)).toEqual(["ログインを直す", "一覧を速く", "題名だけの課題"]);
    await expect(page.locator(".keyword-text")).toHaveAttribute(
      "title",
      "v1.2 リリース、release-1.2",
    );
    expect(api.count()).toBe(before);
  });

  test("MCP の list_tasks の milestones も、同じ決まりで組の題に当てはまる", async ({
    page,
    request,
    baseURL,
  }) => {
    api = await startMilestoneFake();
    const project = await openMilestoneProject(page, request, "MCP で組を絞る", [
      { name: "v1.2", milestones: ["v1.2 リリース", "release-1.2"] },
    ]);
    const before = api.count();
    client = await connectMcp(baseURL);
    const read = async (args: Record<string, unknown>) =>
      titlesOf((await callTool(client as Client, "list_tasks", { project, ...args })).value);

    expect(await read({ milestones: ["v1.2"] })).toEqual([
      "ログインを直す",
      "一覧を速く",
      "題名だけの課題",
    ]);
    expect(await read({ milestones: ["v2.0"] })).toEqual(["設定を足す"]);
    // 組に入った元の名前では、当てはまらない
    expect(await read({ milestones: ["release-1.2"] })).toEqual([]);
    expect(api.count()).toBe(before);
  });
});
