import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { openSearchProject, startSearchFake } from "../filter-tasks/search-support";
import { callTool, connectMcp, titlesOf } from "./support";

let api: FakeApi;
let client: Client | undefined;
test.afterEach(async () => {
  await client?.close();
  await api.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を、127.0.0.1 の偽のサーバーにする
test.describe("read-with-mcp/filter-tasks-by-keywords", () => {
  test("担当者、マイルストーン、タグを指定すると、画面の検索ボックスと同じ決まりで絞った課題が返る。取りに行かない", async ({
    page,
    request,
    baseURL,
  }) => {
    api = await startSearchFake();
    const project = await openSearchProject(page, request, "MCP で絞る");
    const before = api.count();
    client = await connectMcp(baseURL);
    const read = async (args: Record<string, unknown>) =>
      titlesOf((await callTool(client as Client, "list_tasks", { project, ...args })).value);

    // taro と t-yamada は、担当者の対応表で「山田 太郎」にまとめてある
    expect(await read({ assignees: ["山田 太郎"] })).toEqual([
      "ログインを直す",
      "一覧を速く",
      "ログインの PR",
    ]);
    expect(await read({ milestones: ["v2"] })).toEqual(["設定を足す"]);
    // 違う種類はすべてに当てはまるもの
    expect(await read({ assignees: ["山田 太郎"], tags: ["ui"] })).toEqual(["一覧を速く"]);
    // 同じ種類はどれか。大文字と小文字は区別しない
    expect(await read({ tags: ["UI", "BUG"] })).toEqual([
      "ログインを直す",
      "一覧を速く",
      "設定を足す",
      "ログインの PR",
    ]);
    // 当てはまらなければ 0件
    expect(await read({ assignees: ["hanako"], tags: ["bug"] })).toEqual([]);

    expect(api.count()).toBe(before);
  });
});
