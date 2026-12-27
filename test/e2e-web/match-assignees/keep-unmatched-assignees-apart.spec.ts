import { expect, test } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { assigneeOf, openAssignedProject } from "./support";

let api: FakeApi | undefined;
test.afterEach(async () => {
  await api?.close();
});

// 差し替えた範囲: GitHub の課題の一覧、コメント、PR の状態の GraphQL を 127.0.0.1 の偽のサーバーにし、Backlog は CSV で読む
test.describe("match-assignees/keep-unmatched-assignees-apart", () => {
  test("対応表にも自動の比べ方にも当てはまらない表記は、元の表記のまま別の人で出る。記号だけの表記も、元の表記のまま出る", async ({
    page,
    request,
  }) => {
    const opened = await openAssignedProject(page, request, "決まらない", [
      { title: "jiro の課題", github: "jiro" },
      { title: "jirou の課題", backlog: "jirou" },
      { title: "記号だけの課題", backlog: "---" },
    ]);
    api = opened.api;
    expect(await assigneeOf(page, "jiro の課題")).toBe("jiro");
    expect(await assigneeOf(page, "jirou の課題")).toBe("jirou");
    expect(await assigneeOf(page, "記号だけの課題")).toBe("---");
  });
});
