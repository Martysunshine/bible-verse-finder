// Download progress for the first search: the language model, then the chosen text.

export default function Progress({ progress, collection, precision }) {
  const what = progress && progress.what === 'collection'
    ? `Loading the ${collection ? collection.name : 'text'}`
    : `Downloading the language model (${precision === 'fp32' ? '90' : '23'} MB, only once)`
  const pct = progress && progress.total ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : null
  return (
    <div className="progress" role="status" aria-live="polite">
      <span>{what}{pct !== null ? ` · ${pct}%` : '…'}</span>
      <progress max="100" value={pct === null ? undefined : pct} aria-label={what} />
    </div>
  )
}
