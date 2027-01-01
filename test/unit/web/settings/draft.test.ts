import { describe, expect, it } from "vitest";
import type { SettingsDocument } from "../../../../src/core/messages";
import { fromDraft, isDirty, move, toDraft } from "../../../../src/web/settings/draft";

const settings: SettingsDocument = {
  projects: [
    {
      name: "A",
      key: "K",
      sources: [
        "https://github.com/o/r",
        { url: "https://github.com/orgs/o/projects/1", startField: "開始", dueField: "期限" },
        { url: "https://x.backlog.com/projects/P", csv: "/csv/p.csv" },
      ],
    },
    { name: "B", sources: ["https://gitlab.com/g/p"] },
  ],
  credentials: [
    { urlPrefix: "https://github.com/o/", tokenEnv: "GITHUB_TOKEN_O" },
    { urlPrefix: "https://gitlab.example.co.jp/", service: "gitlab", tokenEnv: "GITLAB_TOKEN_X" },
  ],
  members: [{ name: "山田", accounts: ["a", "b"] }],
  milestoneGroups: [{ name: "v1", milestones: ["a", "b"] }],
};

describe("下書きの変換", () => {
  it("読み込んだ設定を下書きにして戻すと、同じ設定になる(startField、dueField、csv を保つ)", () => {
    expect(fromDraft(toDraft(settings))).toEqual(settings);
  });

  it("空の項目は、保存する形から省く", () => {
    const draft = toDraft(settings);
    expect(draft.projects[1]?.key).toBe("");
    expect(fromDraft(draft).projects[1]).toEqual({
      name: "B",
      sources: ["https://gitlab.com/g/p"],
    });
  });
});

describe("保存していない変更", () => {
  it("同じ中身なら変更なし。名前を直す、案件を足す、消す、並べ替えると変更あり", () => {
    const saved = toDraft(settings);
    expect(isDirty(toDraft(settings), saved)).toBe(false);
    const renamed = toDraft(settings);
    renamed.projects[0] = {
      ...(renamed.projects[0] as NonNullable<(typeof renamed.projects)[0]>),
      name: "A2",
    };
    expect(isDirty(renamed, saved)).toBe(true);
    expect(
      isDirty(
        { ...saved, projects: [...saved.projects, { name: "", key: "", sources: [] }] },
        saved,
      ),
    ).toBe(true);
    expect(isDirty({ ...saved, projects: saved.projects.slice(1) }, saved)).toBe(true);
    expect(isDirty({ ...saved, projects: move(saved.projects, 0, 1) }, saved)).toBe(true);
  });
});

describe("move", () => {
  it("隣と入れ替える。端では変えない", () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});
