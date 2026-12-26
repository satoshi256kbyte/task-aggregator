-- 設定の6つのテーブル(docs/データ構造.md「テーブル」)。schema_migrations は migrate.ts が作る。
-- トークンの値の列は作らない(constitution I)。
-- 名前、キー、url_prefix の重なりは制約にしない。DB を直接書き換えられたとき、読む側が上を残して通知するため。
CREATE TABLE settings_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO settings_meta (id, revision) VALUES (1, 0);

CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  key TEXT
);

CREATE TABLE project_sources (
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  url TEXT NOT NULL,
  start_field TEXT,
  due_field TEXT,
  csv TEXT,
  PRIMARY KEY (project_id, position)
);

CREATE TABLE credentials (
  position INTEGER PRIMARY KEY,
  url_prefix TEXT NOT NULL,
  service TEXT CHECK (service IS NULL OR service IN ('backlog', 'github', 'gitlab')),
  token_env TEXT NOT NULL
);

CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  position INTEGER NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE member_accounts (
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  account TEXT NOT NULL,
  PRIMARY KEY (member_id, position)
);
