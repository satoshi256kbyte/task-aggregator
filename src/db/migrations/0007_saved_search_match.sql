-- 保存した検索条件の組み合わせ方(docs/データ構造.md「saved_searches」)。既存の行は by-kind(これまでの決まり)になる。
-- 課題の控えと設定は作り直さない。
ALTER TABLE saved_searches
  ADD COLUMN match TEXT NOT NULL DEFAULT 'by-kind' CHECK (match IN ('by-kind', 'all', 'any'));
