import { describe, expect, it } from "vitest";
import { isSameSourceParent, sourceOfId } from "../../../src/core/parent";

describe("sourceOfId", () => {
  it("GitHub と GitLab は最後の # の前、Backlog は最後の - の前を取得元にする", () => {
    expect(sourceOfId("github:github.com/org/repo-a#12")).toBe("github:github.com/org/repo-a");
    expect(sourceOfId("gitlab:gitlab.com/g/p#3")).toBe("gitlab:gitlab.com/g/p");
    expect(sourceOfId("backlog:example.backlog.com/PROJ_A-12")).toBe(
      "backlog:example.backlog.com/PROJ_A",
    );
  });
});

describe("isSameSourceParent", () => {
  it("同じ取得元の別の課題だけが親になれる", () => {
    const child = "github:github.com/org/repo#2";
    expect(isSameSourceParent(child, "github:github.com/org/repo#1")).toBe(true);
    expect(isSameSourceParent(child, child)).toBe(false);
    expect(isSameSourceParent(child, "github:github.com/org/other#1")).toBe(false);
    expect(isSameSourceParent(child, "gitlab:gitlab.com/org/repo#1")).toBe(false);
    expect(isSameSourceParent("backlog:h/A-2", "backlog:h/B-1")).toBe(false);
    expect(isSameSourceParent("backlog:h/A-2", "backlog:h/A-1")).toBe(true);
  });
});
