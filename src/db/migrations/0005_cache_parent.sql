-- 課題の控えを作り直す(docs/データ構造.md「マイグレーション」)。課題が親課題の id(parent_id)を持つようになったが、
-- 古い控えにはその値がなく、更新は変わった課題だけを取るため、全部取り直しが要る。設定と保存した検索条件には触らない。
-- 形は 0003 と同じで、tasks に parent_id を足す。
DROP TABLE refetch_progress;
DROP TABLE task_refs;
DROP TABLE task_milestones;
DROP TABLE task_assignees;
DROP TABLE task_tags;
DROP TABLE tasks;
DROP TABLE source_cache;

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
  parent_id TEXT,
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
