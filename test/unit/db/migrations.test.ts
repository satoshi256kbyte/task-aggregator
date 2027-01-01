import { describe, expect, it } from "vitest";
import { loadMigrations } from "../../../src/db/migrate";

describe("保存条件のマイグレーション", () => {
  it("0004_saved_searches が含まれる", () => {
    expect(loadMigrations().map((migration) => migration.name)).toContain("saved_searches");
  });

  it("0007_saved_search_match が含まれる", () => {
    expect(loadMigrations().map((migration) => migration.name)).toContain("saved_search_match");
  });
});
