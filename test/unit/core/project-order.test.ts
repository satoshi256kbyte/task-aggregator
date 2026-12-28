import { describe, expect, it } from "vitest";
import { moveProject } from "../../../src/core/project-order";
import type { ApiProject } from "../../../src/core/messages";

const project = (name: string): ApiProject => ({ name, sources: [`https://example.com/${name}`] });

describe("案件の並び替え", () => {
  it("見えている案件の隣と入れ替える", () => {
    expect(
      moveProject([project("A"), project("B"), project("C")], ["A", "B", "C"], "B", -1).map(
        (p) => p.name,
      ),
    ).toEqual(["B", "A", "C"]);
  });

  it("見えない案件の位置を動かさない", () => {
    expect(
      moveProject([project("A"), project("隠し"), project("B")], ["A", "B"], "B", -1).map(
        (p) => p.name,
      ),
    ).toEqual(["B", "隠し", "A"]);
  });

  it("端では変わらない", () => {
    expect(
      moveProject([project("A"), project("B")], ["A", "B"], "A", -1).map((p) => p.name),
    ).toEqual(["A", "B"]);
  });

  it("案件の集まりを変えない", () => {
    const before = [project("A"), project("隠し"), project("B")];
    expect(
      moveProject(before, ["A", "B"], "A", 1)
        .map((p) => p.name)
        .sort(),
    ).toEqual(before.map((p) => p.name).sort());
  });
});
