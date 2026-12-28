import { describe, expect, it } from "vitest";
import { pageQueryString, queryFromSearch, queryString } from "../../../../src/web/board/api";

describe("保存条件の URL", () => {
  it("savedSearch は画面 URL にだけ含める", () => {
    const query = { project: "案件A", savedSearch: "3" };
    expect(pageQueryString(query)).toBe("project=%E6%A1%88%E4%BB%B6A&savedSearch=3");
    expect(queryString(query)).toBe("project=%E6%A1%88%E4%BB%B6A");
    expect(queryFromSearch("?project=%E6%A1%88%E4%BB%B6A&savedSearch=3")).toEqual(query);
  });

  it("savedSearch があれば案件全体の URL にする", () => {
    expect(pageQueryString({ project: "案件A", service: "github", savedSearch: "3" })).toBe(
      "project=%E6%A1%88%E4%BB%B6A&savedSearch=3",
    );
  });
});
