-- 案件ごとの保存した検索条件(docs/データ構造.md「saved_searches」)。課題の控えは作り直さない。
CREATE TABLE saved_searches (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  keywords TEXT NOT NULL
);

CREATE UNIQUE INDEX saved_searches_project_name
  ON saved_searches (project_id, name COLLATE NOCASE);
