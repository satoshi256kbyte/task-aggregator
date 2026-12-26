-- 課題の控えのテーブル(docs/データ構造.md「控えのテーブル」)。控えは取り直せば復元できる写し。
-- 本文とコメントの文、トークン、URL のクエリ、エラーの詳細の列は作らない(constitution I、VI)。
-- 値の形(kind、stream、next など)は CHECK にしない。DB を直接書き換えられたとき、読む側がその取得元だけを空から始めるため。
CREATE TABLE source_cache (
  cache_key TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  complete INTEGER NOT NULL,
  comments_since TEXT
);

CREATE TABLE tasks (
  cache_key TEXT NOT NULL REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  service TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  closed INTEGER NOT NULL,
  start TEXT,
  due TEXT,
  closed_at TEXT,
  url TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  review_approval TEXT,
  review_ci TEXT,
  review_conflict INTEGER,
  seen_in_refetch INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (cache_key, id)
);

CREATE TABLE task_tags (
  cache_key TEXT NOT NULL REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (cache_key, task_id, tag)
);

CREATE TABLE task_assignees (
  cache_key TEXT NOT NULL REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  assignee TEXT NOT NULL,
  PRIMARY KEY (cache_key, task_id, assignee)
);

CREATE TABLE task_milestones (
  cache_key TEXT NOT NULL REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  milestone TEXT NOT NULL,
  PRIMARY KEY (cache_key, task_id, milestone)
);

CREATE TABLE task_refs (
  cache_key TEXT NOT NULL REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  ref TEXT NOT NULL,
  from_comment INTEGER NOT NULL,
  PRIMARY KEY (cache_key, task_id, ref, from_comment)
);

CREATE TABLE refetch_progress (
  cache_key TEXT PRIMARY KEY REFERENCES source_cache (cache_key) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  next TEXT NOT NULL,
  stream TEXT NOT NULL
);
