// PR と MR の札と、札で絞る操作と並び(docs/画面構成.md「課題の画面」)。
// 札の文字とクラスは固定の表から選び、外から来た値は使わない。色は src/core/contrast.ts と同じ値を styles.css に置く。
import { ALL_TAGS, branchTags, deriveTags, TAG_LABELS, tagRank } from "../../core/tags";
import type { Tag } from "../../core/tags";
import type { BoardTask } from "../../core/messages";

const TAG_STYLE: Record<Tag, string> = {
  draft: "tag-outline",
  approved: "tag-fill",
  changes_requested: "tag-fill tag-problem",
  unapproved: "tag-outline",
  unknown: "tag-dashed",
  ci_success: "tag-fill",
  ci_failure: "tag-fill tag-problem",
  ci_running: "tag-fill",
  conflict: "tag-fill tag-problem",
};

export type SortMode = "due" | "tags";

function TagMark({ tag }: { tag: Tag }) {
  return <span class={`tag tag-${tag} ${TAG_STYLE[tag]}`}>{TAG_LABELS[tag]}</span>;
}

/** 一覧の行の札。全部を出し、収まらなければ折り返す。札がなければ何も出さない */
export function PullTags({ task }: { task: BoardTask }) {
  const tags = deriveTags(task);
  if (tags.length === 0) return null;
  return (
    <span class="tags">
      {tags.map((tag) => (
        <TagMark key={tag} tag={tag} />
      ))}
    </span>
  );
}

/** ガントの枝の行の札。行の高さが決まっているので、札の順の上から2つと「+n」。全部は title と読み上げで */
export function BranchTags({ task }: { task: BoardTask }) {
  const { shown, hidden } = branchTags(task);
  if (shown.length === 0) return null;
  const label = [...deriveTags(task)]
    .sort((a, b) => tagRank(a) - tagRank(b))
    .map((tag) => TAG_LABELS[tag])
    .join("、");
  return (
    <span class="branch-badges" title={label} aria-label={label}>
      {shown.map((tag) => (
        <TagMark key={tag} tag={tag} />
      ))}
      {hidden > 0 && <span class="tag tag-more tag-outline">{`+${String(hidden)}`}</span>}
    </span>
  );
}

export interface TagControlsProps {
  /** 札ごとの、サービスの印で見えているものの数。札の選択では変えない */
  counts: Record<Tag, number>;
  selected: ReadonlySet<Tag>;
  onToggle: (tag: Tag) => void;
  sort: SortMode;
  onSort: (sort: SortMode) => void;
}

/** 上の帯の「札で絞る」と「並び」。一覧のときだけ出す */
export function TagControls({ counts, selected, onToggle, sort, onSort }: TagControlsProps) {
  return (
    <div class="tag-controls">
      <div class="tag-filter" role="group" aria-label="札で絞る">
        {ALL_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            class={`tag-filter-button tag-${tag}`}
            aria-pressed={selected.has(tag)}
            onClick={() => {
              onToggle(tag);
            }}
          >
            <span class="tag-name">{TAG_LABELS[tag]}</span>
            <span class="tag-count">{String(counts[tag])}</span>
          </button>
        ))}
      </div>
      <label>
        並び{" "}
        <select
          class="sort-select"
          value={sort}
          onChange={(event) => {
            onSort(event.currentTarget.value === "tags" ? "tags" : "due");
          }}
        >
          <option value="due">期限の順</option>
          <option value="tags">札の順</option>
        </select>
      </label>
    </div>
  );
}
