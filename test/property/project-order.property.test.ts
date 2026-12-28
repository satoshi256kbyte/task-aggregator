import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { moveProject } from "../../src/core/project-order";
import type { ApiProject } from "../../src/core/messages";

const uniqueNames = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 8 }), {
  minLength: 1,
  maxLength: 8,
});
const toProjects = (names: readonly string[]): ApiProject[] =>
  names.map((name) => ({ name, sources: [`https://example.com/${encodeURIComponent(name)}`] }));

describe("案件の並び替えの性質", () => {
  it("並び替えても案件の集まりは変わらない", () => {
    void fc.assert(
      fc.property(uniqueNames, (names) => {
        const visible = names.filter((_, index) => index % 2 === 0);
        const current = visible[1] ?? visible[0];
        if (current === undefined) return;
        const result = moveProject(toProjects(names), visible, current, -1);
        expect(result.map((project) => project.name).sort()).toEqual([...names].sort());
      }),
    );
  });
});
