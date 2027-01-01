import http from "node:http";
import https from "node:https";
import net from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE, makeApp } from "./support";
import type { TestApp } from "./support";

let t: TestApp;
beforeEach(() => {
  t = makeApp();
});
afterEach(() => {
  t.close();
  vi.restoreAllMocks();
});

const put = (body: Record<string, unknown> = {}) =>
  t.app.request(`${BASE}/api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      revision: 0,
      projects: [{ name: "案件A", sources: ["https://github.com/org/repo"] }],
      credentials: [],
      members: [],
      ...body,
    }),
  });
const post = (body: unknown) =>
  t.app.request(`${BASE}/api/saved-searches`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const deleteSearch = (project: string, id: number) =>
  t.app.request(`${BASE}/api/saved-searches/${String(id)}?project=${encodeURIComponent(project)}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  });

describe("保存した検索条件の API", () => {
  it("保存条件を作成し、値を返す", async () => {
    await put({});
    const res = await post({
      project: "案件A",
      name: "  今週  ",
      keywords: [{ kind: "tag", value: "重要" }],
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ project: "案件A", name: "今週" });
  });

  it("組み合わせ方を保存して返し、省略は by-kind、ほかの値は 422", async () => {
    await put({});
    const saved = await post({ project: "案件A", name: "全部", match: "all", keywords: [] });
    expect(saved.status).toBe(201);
    expect(await saved.json()).toMatchObject({ name: "全部", match: "all" });
    const omitted = await post({ project: "案件A", name: "省略", keywords: [] });
    expect(await omitted.json()).toMatchObject({ match: "by-kind" });
    const bad = await post({ project: "案件A", name: "不正", match: "some", keywords: [] });
    expect(bad.status).toBe(422);
    expect(await bad.json()).toEqual({ errors: [{ path: "match", code: "match" }] });
    const removed = await deleteSearch("案件A", 1);
    expect(await removed.json()).toMatchObject({ match: "all" });
  });

  it("案件がなく、または形が違うと値を返さず 422/404", async () => {
    expect((await post({ project: "ない", name: "x", keywords: [] })).status).toBe(404);
    await put({});
    const res = await post({ project: "案件A", name: "秘密", keywords: "秘密" });
    expect(res.status).toBe(422);
    const body = await res.text();
    expect(body).not.toContain("秘密");
  });

  it("削除した値を返し、元に戻す作成で同名を上書きしない", async () => {
    await put({});
    const created = (await (
      await post({ project: "案件A", name: "条件", keywords: [] })
    ).json()) as {
      id: number;
      name: string;
      keywords: unknown[];
    };
    const removed = await deleteSearch("案件A", created.id);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ name: "条件", keywords: [] });
    const restored = await post({
      project: "案件A",
      name: created.name,
      keywords: created.keywords,
    });
    expect(restored.status).toBe(201);
  });

  it("保存条件の操作で外部通信をしない", async () => {
    const spies = [
      vi.spyOn(globalThis, "fetch"),
      vi.spyOn(http, "request"),
      vi.spyOn(https, "request"),
      vi.spyOn(net.Socket.prototype, "connect"),
    ];
    await put({});
    await post({ project: "案件A", name: "条件", keywords: [] });
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
