import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { FakeApi } from "../../fake-api/server";
import { fakeServices, openBoard, putProjects } from "../board-support";
import type { ApiProject } from "../../../src/core/messages";

export { putProjects, openBoard };
export { unique } from "../edit-settings/support";

/** 偽のサーバーを立てる。保存しても取りに行かないことを、要求の数で確かめる */
export function idleServices(): Promise<FakeApi> {
  return fakeServices(() => undefined);
}

export const nav = (page: Page) => page.getByRole("navigation", { name: "案件の一覧" });
export const dialog = (page: Page) => page.getByRole("dialog");
export const field = (page: Page, label: string): Locator => dialog(page).getByLabel(label);
export const saveButton = (page: Page): Locator =>
  dialog(page).getByRole("button", { name: "保存", exact: true });
export const deleteButton = (page: Page): Locator =>
  dialog(page).getByRole("button", { name: "消す", exact: true });

/** 案件に、保存した検索条件を足す */
export async function addSavedSearch(
  request: APIRequestContext,
  project: string,
  name: string,
): Promise<void> {
  const res = await request.post("/api/saved-searches", {
    data: { project, name, match: "any", keywords: [{ kind: "tag", value: "重要" }] },
  });
  expect(res.ok()).toBe(true);
}

export interface SettingsBody {
  revision: number;
  projects: (ApiProject & { id: number })[];
}

export async function settingsOf(request: APIRequestContext): Promise<SettingsBody> {
  return (await (await request.get("/api/settings")).json()) as SettingsBody;
}

/** 設定を、いまの revision で、別の要求から書き換える(外で設定が変わった状況を作る) */
export async function changeOutside(
  request: APIRequestContext,
  members: { name: string; accounts: string[] }[],
): Promise<void> {
  const current = await settingsOf(request);
  const res = await request.put("/api/settings", {
    data: {
      revision: current.revision,
      projects: current.projects,
      credentials: [],
      members,
      milestoneGroups: [],
    },
  });
  expect(res.status()).toBe(200);
}

/** 案件の保存した検索条件の名前(木が読む応答) */
export async function savedSearchNames(page: Page, project: string): Promise<string[]> {
  const res = await page.request.get("/api/state");
  const body = (await res.json()) as {
    projects: { name: string; savedSearches?: { name: string }[] }[];
  };
  return (body.projects.find((p) => p.name === project)?.savedSearches ?? []).map((s) => s.name);
}
