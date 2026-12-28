import { describe, expect, it } from "vitest";
import { pullRequestsOnly } from "../../../src/core/pull-requests";

describe("PR/MRだけの絞り込み", () => {
  it("pull_request と merge_request だけを選ぶ", () => {
    const tasks = [
      { id: "i", kind: "issue" as const },
      { id: "p", kind: "pull_request" as const },
      { id: "m", kind: "merge_request" as const },
    ];
    expect(pullRequestsOnly(tasks).map((task) => task.id)).toEqual(["p", "m"]);
  });
});
