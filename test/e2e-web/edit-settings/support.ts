import type { Page } from "@playwright/test";

/** 同じ起源(画面のサーバー)以外への要求を集める。外部サービスへ取りに行かないことを確かめるため */
export function collectOutside(page: Page, origin: string): string[] {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("data:")) outside.push(url);
  });
  return outside;
}

/** テストどうしで名前が重ならないよう、案件の名前に付ける */
export function unique(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1000))}`;
}
