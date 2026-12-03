import { tagChipClass } from '../config/tags.js'
import './TagChips.css'

// Single-select tag filter: "All" first, then the tags passed in (only tags in
// use). Tapping the selected tag again goes back to All. Each tag keeps its
// own colour; the selected one is terracotta.
export default function TagChips({ tags, selected, onSelect }) {
  return (
    <div className="tag-chips" role="group" aria-label="Filter by tag">
      <button
        type="button"
        className="chip chip--surface tag-chips__chip"
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
      >
        All
      </button>
      {tags.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`chip ${tagChipClass(t)} tag-chips__chip`}
          aria-pressed={selected === t.id}
          onClick={() => onSelect(selected === t.id ? null : t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
