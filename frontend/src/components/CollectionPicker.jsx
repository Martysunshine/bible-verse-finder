// The five texts as a radio group: one tab stop, arrow keys move between options.

function formatMB(bytes) {
  return `${(bytes / 1e6).toFixed(bytes < 1e6 ? 1 : 0)} MB` // keep the number and unit together
}

export default function CollectionPicker({ collections, selected, onChoose, showSizes }) {
  if (!collections.length) return <p className="hint">Loading the list of texts…</p>
  return (
    <div className="picker">
      {collections.map((c) => (
        <label key={c.id} className={selected === c.id ? 'option selected' : 'option'}>
          <input
            type="radio"
            name="collection"
            value={c.id}
            checked={selected === c.id}
            onChange={() => onChoose(c.id)}
          />
          <span className="option-name">{c.name}</span>
          <span className="option-faith">{c.faith}</span>
          <span className="option-meta">
            {c.verses.toLocaleString('en')}{' '}verses
            {showSizes && c.sizeBytes ? ` · ${formatMB(c.sizeBytes)}` : ''}
          </span>
        </label>
      ))}
    </div>
  )
}
