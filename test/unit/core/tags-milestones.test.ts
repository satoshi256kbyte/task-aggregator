import { describe, expect, it } from "vitest";
import { cleanMilestones, cleanTags, normalizeTask } from "../../../src/core/normalize";

describe("cleanTags と cleanMilestones(docs/データ構造.md)", () => {
  it("空と null を捨て、重なりを1つにして、元の並びを保つ", () => {
    expect(cleanTags(["bug", null, "", "ui", "bug"])).toEqual(["bug", "ui"]);
    expect(cleanMilestones(["v2", "", "v1", "v2"])).toEqual(["v2", "v1"]);
  });

  it("タグは50件、マイルストーンは20件を超える分を捨てる", () => {
    const many = Array.from({ length: 60 }, (_, i) => `x${String(i)}`);
    expect(cleanTags(many)).toEqual(many.slice(0, 50));
    expect(cleanMilestones(many)).toEqual(many.slice(0, 20));
  });

  it("1件100文字を超える分を、文字の区切りで捨てる", () => {
    expect(cleanTags(["😀".repeat(101)])).toEqual(["😀".repeat(100)]);
    expect(cleanMilestones(["あ".repeat(120)])).toEqual(["あ".repeat(100)]);
  });
});

describe("normalizeTask の tags と milestones", () => {
  const raw = {
    id: "github:github.com/o/r#1",
    kind: "pull_request" as const,
    service: "github" as const,
    title: "t",
    status: "open",
    closed: false,
    assignees: [],
    start: null,
    due: null,
    url: "https://github.com/o/r/pull/1",
    updatedAt: "2026-12-01T00:00:00Z",
  };

  it("プルリクエストでも、タグとマイルストーンを持つ", () => {
    const task = normalizeTask({ ...raw, tags: ["a", "a", ""], milestones: ["m"] });
    expect(task?.tags).toEqual(["a"]);
    expect(task?.milestones).toEqual(["m"]);
  });

  it("渡さなければ空の配列", () => {
    const task = normalizeTask(raw);
    expect(task?.tags).toEqual([]);
    expect(task?.milestones).toEqual([]);
  });
});
