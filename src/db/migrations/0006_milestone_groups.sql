-- マイルストーンの名寄せの組(docs/データ構造.md「milestoneGroups」)。設定と課題の控えは作り直さない。
CREATE TABLE milestone_groups (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE milestone_group_names (
  group_id INTEGER NOT NULL REFERENCES milestone_groups (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  milestone TEXT NOT NULL,
  PRIMARY KEY (group_id, position)
);
