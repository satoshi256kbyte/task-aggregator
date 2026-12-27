import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { assigneeOf, openAssignedProject } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("match-assignees/match-by-member-table", () => {
  test("対応表に書いた表記は、サービスが違っても、大文字小文字と空白と記号の違いを無視して、メンバーの名前で出る。重なりは上のメンバーにまとめる", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(
      page,
      request,
      "対応表",
      [
        { title: "GitHub の課題", github: "taro" },
        { title: "Backlog の課題", backlog: "T Yamada" },
        { title: "重なる表記の課題", github: "zed" },
      ],
      [
        { name: "山田 太郎", accounts: ["taro", "t-yamada", "zed"] },
        { name: "別の人", accounts: ["zed"] },
      ],
    );
    api = opened.api;
    expect(await assigneeOf(page, "GitHub の課題")).toBe("山田 太郎");
    expect(await assigneeOf(page, "Backlog の課題")).toBe("山田 太郎");
    expect(await assigneeOf(page, "重なる表記の課題")).toBe("山田 太郎");
  });
});
